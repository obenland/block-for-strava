import {
	test as base,
	expect,
	type APIRequestContext,
	type FrameLocator,
	type Locator,
	type Page,
} from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

type Author = {
	/** Cookies of the signed-in author. */
	storageState: Awaited< ReturnType< APIRequestContext[ 'storageState' ] > >;
	/** Nonce that REST API requests need besides the cookies. */
	nonce: string;
};

/** Docker project that the test site runs in. */
let dockerProject = '';

/**
 * Runs PHP on the test site.
 *
 * Talks to the container directly. `wp-env run` takes longer, and running it in
 * several workers at once breaks the file in which wp-env remembers the site.
 *
 * @param code PHP code.
 */
function php( code: string ): void {
	dockerProject ||= execFileSync(
		'docker',
		[
			'ps',
			`--filter=publish=${ process.env.WP_ENV_PORT ?? '8888' }`,
			'--format={{.Label "com.docker.compose.project"}}',
		],
		{ encoding: 'utf8' }
	).trim();

	execFileSync( 'docker', [
		'exec',
		`${ dockerProject }-cli-1`,
		'wp',
		'eval',
		code,
	] );
}

/**
 * The block editor, as a user sees it.
 */
class Editor {
	/** Page that the editor runs in. */
	readonly page: Page;
	/** Frame with the content of the post. */
	readonly canvas: FrameLocator;
	/** Toolbar of the selected block. */
	readonly toolbar: Locator;
	/** Sidebar with the settings of the post and the selected block. */
	readonly settings: Locator;
	/** The Strava block. */
	readonly block: Locator;
	/** Embed that the Strava block shows. */
	readonly preview: Locator;

	/**
	 * Locates the parts of the editor that the tests use.
	 *
	 * @param page Playwright page.
	 */
	constructor( page: Page ) {
		this.page = page;
		this.canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		this.toolbar = page.getByRole( 'toolbar', { name: 'Block tools' } );
		this.settings = page.getByRole( 'region', { name: 'Editor settings' } );
		this.block = this.canvas.getByRole( 'document', {
			name: 'Block: Strava',
		} );
		this.preview = this.block.getByTitle( 'Strava embed' );
	}

	/**
	 * Pastes text from the clipboard into the first line of an empty post.
	 *
	 * @param text Text to paste.
	 */
	async pasteOnFirstLine( text: string ): Promise< void > {
		await this.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await this.page.evaluate(
			( value ) => navigator.clipboard.writeText( value ),
			text
		);
		await this.page.keyboard.press( 'ControlOrMeta+v' );
	}

	/**
	 * Saves the post.
	 */
	async save(): Promise< void > {
		await this.page
			.getByRole( 'button', { name: 'Save', exact: true } )
			.click();
		await this.page
			.getByRole( 'button', { name: 'Dismiss this notice' } )
			.filter( { hasText: 'Post updated.' } )
			.click();
	}
}

interface TestFixtures {
	createPost: ( content?: string ) => Promise< number >;
	editor: Editor;
	storeStravaAnswer: ( transient: string, value: string ) => void;
}

interface WorkerFixtures {
	author: Author;
}

/** Playwright's test, signed in and with what the tests need to work with posts. */
export const test = base.extend< TestFixtures, WorkerFixtures >( {
	// A user of the worker's own, who has already closed the editor's welcome guide.
	author: [
		async ( { playwright }, provide, { project } ) => {
			const username = `strava-e2e-${ randomUUID() }`;
			const password = randomUUID();
			php( `
				$user_id = wp_insert_user( array(
					'user_login' => '${ username }',
					'user_pass'  => '${ password }',
					'role'       => 'editor',
				) );
				update_user_meta( $user_id, $GLOBALS['wpdb']->get_blog_prefix() . 'persisted_preferences', array(
					'core/edit-post' => array( 'welcomeGuide' => false ),
					'_modified'      => gmdate( 'c' ),
				) );
			` );

			const request = await playwright.request.newContext( {
				baseURL: project.use.baseURL,
			} );
			await request.get( '/wp-login.php' );
			// Leads to the nonce instead of the dashboard, which would create a draft.
			const nonce = await request.post( '/wp-login.php', {
				form: {
					log: username,
					pwd: password,
					testcookie: '1',
					redirect_to: '/wp-admin/admin-ajax.php?action=rest-nonce',
				},
			} );
			await provide( {
				storageState: await request.storageState(),
				nonce: await nonce.text(),
			} );
			await request.dispose();

			// Without the first part, WordPress would move the posts to the trash.
			php( `
				$user_id = get_user_by( 'login', '${ username }' )->ID;
				foreach ( get_posts( array( 'author' => $user_id, 'numberposts' => -1 ) ) as $post ) {
					wp_delete_post( $post->ID, true );
				}
				require_once ABSPATH . 'wp-admin/includes/user.php';
				wp_delete_user( $user_id );
			` );
		},
		{ scope: 'worker' },
	],

	storageState: ( { author }, provide ) => provide( author.storageState ),

	editor: ( { page }, provide ) => provide( new Editor( page ) ),

	createPost: ( { request, author }, provide ) =>
		provide( async ( content = '' ) => {
			const response = await request.post( '/wp-json/wp/v2/posts', {
				headers: { 'X-WP-Nonce': author.nonce },
				data: {
					title: 'Morning ride',
					// WordPress can give posts created at the same time the same one.
					slug: randomUUID(),
					status: 'publish',
					content,
				},
			} );
			expect( response.status() ).toBe( 201 );
			return ( await response.json() ).id;
		} ),

	// Puts what Strava would have answered into the plugin's own cache, given as PHP.
	storeStravaAnswer: async ( {}, provide ) => {
		const transients: string[] = [];

		await provide( ( transient, value ) => {
			transients.push( transient );
			php(
				`set_transient( '${ transient }', ${ value }, HOUR_IN_SECONDS );`
			);
		} );

		php(
			transients
				.map( ( name ) => `delete_transient( '${ name }' );` )
				.join( ' ' )
		);
	},
} );

export { expect };
