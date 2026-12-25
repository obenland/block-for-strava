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

type StorageState = Awaited<
	ReturnType< APIRequestContext[ 'storageState' ] >
>;

/**
 * Runs PHP on the test site.
 *
 * @param code PHP code.
 * @return Its output.
 */
function php( code: string ): string {
	return execFileSync(
		'wp-env',
		[ 'run', 'cli', 'wp', 'eval', code.replace( /\s+/g, ' ' ) ],
		{ encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'inherit' ] }
	).trim();
}

/**
 * The block editor, as a user sees it.
 */
class Editor {
	readonly page: Page;
	readonly canvas: FrameLocator;
	readonly toolbar: Locator;
	readonly settings: Locator;
	readonly block: Locator;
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
	 * Opens a post.
	 *
	 * @param postId Post ID.
	 */
	async open( postId: string ): Promise< void > {
		await this.page.goto(
			`/wp-admin/post.php?post=${ postId }&action=edit`
		);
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
	 * Clicks a button in the toolbar of the selected block.
	 *
	 * @param name Button label.
	 */
	async clickToolbarButton( name: string ): Promise< void > {
		await this.toolbar.getByRole( 'button', { name, exact: true } ).click();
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
	createPost: ( content?: string ) => string;
	editor: Editor;
	storeStravaAnswer: ( transient: string, value: string ) => void;
}

interface WorkerFixtures {
	author: StorageState;
}

export const test = base.extend< TestFixtures, WorkerFixtures >( {
	// A user of the tests' own, who has already closed the editor's welcome guide.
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
			await request.post( '/wp-login.php', {
				form: { log: username, pwd: password, testcookie: '1' },
			} );
			await provide( await request.storageState() );
			await request.dispose();

			php( `
				require_once ABSPATH . 'wp-admin/includes/user.php';
				wp_delete_user( get_user_by( 'login', '${ username }' )->ID );
			` );
		},
		{ scope: 'worker' },
	],

	storageState: ( { author }, provide ) => provide( author ),

	editor: ( { page }, provide ) => provide( new Editor( page ) ),

	// Publishes a post and returns its ID.
	createPost: async ( {}, provide ) => {
		const postIds: string[] = [];

		await provide( ( content = '' ) => {
			const encoded = Buffer.from( content ).toString( 'base64' );
			const postId = php( `
				echo wp_insert_post( wp_slash( array(
					'post_title'   => 'Morning ride',
					'post_status'  => 'publish',
					'post_content' => base64_decode( '${ encoded }' ),
				) ) );
			` );
			postIds.push( postId );
			return postId;
		} );

		php(
			postIds
				.map( ( postId ) => `wp_delete_post( ${ postId }, true );` )
				.join( ' ' )
		);
	},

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
