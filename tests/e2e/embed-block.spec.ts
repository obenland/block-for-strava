import { createHash } from 'node:crypto';
import { test, expect } from './utils';

/**
 * Hashes a string like PHP's md5(), which the plugin uses in its cache keys.
 *
 * @param value String to hash.
 */
const md5 = ( value: string ): string =>
	createHash( 'md5' ).update( value ).digest( 'hex' );

/**
 * Builds the saved form of a Strava block.
 *
 * @param attributes Block attributes.
 */
const stravaBlock = ( attributes: Record< string, unknown > ): string =>
	`<!-- wp:block-for-strava/embed ${ JSON.stringify( attributes ) } /-->`;

test.describe( 'Adding a Strava block', () => {
	test( 'the block inserter finds it, shows a sample, and it embeds the link entered into it', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await page.getByRole( 'button', { name: 'Block Inserter' } ).click();
		await page
			.getByRole( 'searchbox', { name: 'Search' } )
			.fill( 'cycling' );
		const options = page
			.getByRole( 'region', { name: 'Block Library' } )
			.getByRole( 'option' );
		await expect( options ).toHaveText( [ 'Strava' ] );
		await options.hover();
		await expect(
			page
				.frameLocator(
					'iframe[title="Editor canvas"]:not([name="editor-canvas"])'
				)
				.getByTitle( 'Strava embed' )
		).toHaveAttribute(
			'src',
			'https://strava-embeds.com/route/3379104463896442748?style=satellite&terrain=3d'
		);

		await options.click();
		await editor.block
			.getByRole( 'textbox', { name: 'Embed URL' } )
			.fill( ' https://www.strava.com/routes/111 ' );
		await editor.block.getByRole( 'button', { name: 'Embed' } ).click();
		await expect( editor.preview ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/route/111'
		);

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( page.getByTitle( 'Strava embed' ) ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/route/111'
		);
	} );

	for ( const { type, link, src } of [
		{
			type: 'activity',
			link: 'https://www.strava.com/activities/222?utm_source=ios_share',
			src: 'https://strava-embeds.com/activity/222',
		},
		{
			type: 'route',
			link: 'https://www.strava.com/routes/222',
			src: 'https://strava-embeds.com/route/222',
		},
		{
			type: 'segment',
			link: 'https://www.strava.com/segments/222',
			src: 'https://strava-embeds.com/segment/222',
		},
	] ) {
		test( `a link to a Strava ${ type } pasted on its own line becomes an embed`, async ( {
			page,
			createPost,
			editor,
		} ) => {
			const postId = await createPost();
			await page.goto(
				`/wp-admin/post.php?post=${ postId }&action=edit`
			);

			await editor.pasteOnFirstLine( link );
			await expect( editor.preview ).toHaveAttribute( 'src', src );

			await editor.save();
			await page.goto( `/?p=${ postId }` );
			await expect( page.getByTitle( 'Strava embed' ) ).toHaveAttribute(
				'src',
				src
			);
		} );
	}

	test( 'pasted embed code keeps the share code of a private activity', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const src =
			'https://strava-embeds.com/activity/333?token=NOT-A-REAL-TOKEN';
		const postId = await createPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.pasteOnFirstLine(
			'<div class="strava-embed-placeholder" data-embed-type="activity" data-embed-id="333" data-style="standard" data-from-embed="false" data-token="NOT-A-REAL-TOKEN"></div><script src="https://strava-embeds.com/embed.js"></script>'
		);
		await expect( editor.preview ).toHaveAttribute( 'src', src );

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( page.getByTitle( 'Strava embed' ) ).toHaveAttribute(
			'src',
			src
		);
	} );

	test( 'a Strava link entered into a generic Embed block turns it into a Strava block', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await page.getByRole( 'button', { name: 'Block Inserter' } ).click();
		await page.getByRole( 'searchbox', { name: 'Search' } ).fill( 'embed' );
		await page
			.getByRole( 'option', { name: 'Embed', exact: true } )
			.click();
		const embed = editor.canvas.getByRole( 'document', {
			name: 'Block: Embed',
		} );
		await embed
			.getByRole( 'textbox', { name: 'Embed URL' } )
			.fill( 'https://www.strava.com/segments/444' );
		await embed.getByRole( 'button', { name: 'Embed' } ).click();

		await expect( editor.preview ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/segment/444'
		);
	} );

	test( 'a Strava link in a paragraph can be transformed into an embed', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const src = 'https://strava-embeds.com/segment/123';
		const postId = await createPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'https://www.strava.com/segments/123' );
		// The toolbar is hidden while typing.
		await page.keyboard.press( 'Escape' );
		await editor.toolbar
			.getByRole( 'button', { name: 'Paragraph', exact: true } )
			.click();
		await page
			.getByRole( 'menu', { name: 'Paragraph' } )
			.getByRole( 'menuitem', { name: 'Strava' } )
			.click();
		await expect( editor.preview ).toHaveAttribute( 'src', src );

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( page.getByTitle( 'Strava embed' ) ).toHaveAttribute(
			'src',
			src
		);
		await expect( page.locator( 'figcaption' ) ).toHaveCount( 0 );
	} );

	test( 'a paragraph’s link text becomes the caption, and its anchor and width stay', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const text = 'Tom & Jerry’s <b>loop</b>';
		const postId = await createPost(
			'<!-- wp:paragraph {"align":"wide"} -->\n' +
				'<p class="alignwide" id="our-loop"><a href="https://www.strava.com/segments/124">Tom &amp; Jerry’s &lt;b&gt;loop&lt;/b&gt;</a></p>\n' +
				'<!-- /wp:paragraph -->'
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		await paragraph.click();
		await editor.toolbar
			.getByRole( 'button', { name: 'Paragraph', exact: true } )
			.click();
		await page
			.getByRole( 'menu', { name: 'Paragraph' } )
			.getByRole( 'menuitem', { name: 'Strava' } )
			.click();
		const caption = editor.block.getByRole( 'textbox', {
			name: 'Strava embed caption',
		} );
		await expect( caption ).toHaveText( text );

		await page.getByRole( 'button', { name: 'Undo' } ).click();
		await expect( paragraph ).toHaveText( text );
		await page.getByRole( 'button', { name: 'Redo' } ).click();
		await expect( caption ).toHaveText( text );

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		const figure = page.getByRole( 'figure' );
		await expect( figure ).toHaveAttribute( 'id', 'our-loop' );
		await expect( figure ).toContainClass( 'alignwide' );
		await expect( figure.locator( 'figcaption' ) ).toHaveText( text );
	} );

	test( 'an Embed block from an older post stays as it is until it’s transformed, and keeps its settings then', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost(
			'<!-- wp:embed {"url":"https://www.strava.com/routes/555","align":"wide"} -->\n' +
				'<figure class="wp-block-embed alignwide" id="old-ride"><div class="wp-block-embed__wrapper">\nhttps://www.strava.com/routes/555\n</div>' +
				'<figcaption class="wp-element-caption">Our <em>old</em> route</figcaption></figure>\n' +
				'<!-- /wp:embed -->'
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Embed' } )
			.click();
		await expect(
			page.getByRole( 'button', { name: 'Save', exact: true } )
		).toBeDisabled();

		await editor.toolbar
			.getByRole( 'button', { name: 'Embed', exact: true } )
			.click();
		await page
			.getByRole( 'menu', { name: 'Embed' } )
			.getByRole( 'menuitem', { name: 'Strava' } )
			.click();
		await expect( editor.preview ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/route/555'
		);

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		const figure = page
			.getByRole( 'figure' )
			.filter( { has: page.getByTitle( 'Strava embed' ) } );
		await expect( figure ).toHaveAttribute( 'id', 'old-ride' );
		await expect( figure ).toContainClass( 'alignwide' );
		await expect( figure.locator( 'figcaption' ) ).toHaveText(
			'Our old route'
		);
	} );
} );

test.describe( 'Changing a Strava block', () => {
	test( 'route options change the preview and the published embed', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const src =
			'https://strava-embeds.com/route/666?style=satellite&hideElevation=true&units=metric&fullWidth=true&terrain=3d&surfaceType=true';
		const postId = await createPost(
			stravaBlock( { url: 'https://www.strava.com/routes/666' } )
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
		await expect( editor.preview ).toHaveCSS( 'max-width', '600px' );

		// Clicks the middle of the map, which has to select the block.
		await editor.block.click();
		await editor.settings.getByLabel( 'Show elevation profile' ).uncheck();
		await editor.settings.getByRole( 'radio', { name: 'Metric' } ).check();
		await editor.settings
			.getByRole( 'radio', { name: 'Responsive' } )
			.check();
		await editor.settings
			.getByLabel( 'Map style' )
			.selectOption( 'Satellite' );
		await editor.settings.getByRole( 'radio', { name: '3D' } ).check();
		await editor.settings
			.getByLabel( 'Highlight unpaved surfaces' )
			.check();
		await expect( editor.preview ).toHaveAttribute( 'src', src );
		await expect( editor.preview ).not.toHaveCSS( 'max-width', '600px' );

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		const embed = page.getByTitle( 'Strava embed' );
		await expect( embed ).toHaveAttribute( 'src', src );
		await expect( embed ).not.toHaveCSS( 'max-width', '600px' );
	} );

	test( 'segments don’t offer route options', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost(
			stravaBlock( { url: 'https://www.strava.com/segments/666' } )
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.block.click();

		await expect(
			editor.settings.getByRole( 'heading', { name: 'Strava' } )
		).toBeVisible();
		await expect(
			editor.settings.getByRole( 'button', { name: 'Route options' } )
		).toBeHidden();
	} );

	test( 'a caption can be added and removed from the toolbar', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost(
			stravaBlock( { url: 'https://www.strava.com/routes/777' } )
		);
		const publishedCaption = page.getByRole( 'figure', {
			name: 'Sunday loop',
		} );

		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
		await editor.block.click();
		await editor.toolbar
			.getByRole( 'button', { name: 'Add caption', exact: true } )
			.click();
		await page.keyboard.type( 'Sunday loop' );
		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( publishedCaption ).toBeVisible();

		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
		await editor.block
			.getByRole( 'textbox', { name: 'Strava embed caption' } )
			.click();
		await editor.toolbar
			.getByRole( 'button', { name: 'Remove caption', exact: true } )
			.click();
		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( page.getByTitle( 'Strava embed' ) ).toBeVisible();
		await expect( publishedCaption ).toBeHidden();
	} );

	test( 'alignment, anchor and margin reach the published page', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost(
			stravaBlock( { url: 'https://www.strava.com/segments/888' } )
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.block.click();
		await editor.toolbar
			.getByRole( 'button', { name: 'Align block', exact: true } )
			.click();
		await page.getByRole( 'menuitemradio', { name: 'Full width' } ).click();
		await editor.settings
			.getByRole( 'button', { name: 'Set custom value' } )
			.first()
			.click();
		await editor.settings
			.getByRole( 'spinbutton', { name: 'Vertical margin' } )
			.fill( '42' );
		await editor.settings
			.getByRole( 'button', { name: 'Advanced' } )
			.click();
		await editor.settings
			.getByRole( 'textbox', { name: 'HTML anchor' } )
			.fill( 'climb' );

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		const figure = page
			.getByRole( 'figure' )
			.filter( { has: page.getByTitle( 'Strava embed' ) } );
		await expect( figure ).toContainClass( 'alignfull' );
		await expect( figure ).toHaveAttribute( 'id', 'climb' );
		await expect( figure ).toHaveCSS( 'margin-top', '42px' );
	} );

	test( 'a new link replaces the old one, and only another activity drops the share code', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost(
			stravaBlock( {
				url: 'https://www.strava.com/activities/999',
				stravaEmbedToken: 'NOT-A-REAL-TOKEN',
			} )
		);
		const url = editor.block.getByRole( 'textbox', { name: 'Embed URL' } );
		const embed = editor.block.getByRole( 'button', { name: 'Embed' } );
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
		await editor.block.click();

		await editor.toolbar
			.getByRole( 'button', { name: 'Edit URL', exact: true } )
			.click();
		await expect( url ).toHaveValue(
			'https://www.strava.com/activities/999'
		);
		await url.fill( 'https://www.strava.com/activities/999?share=1' );
		await embed.click();
		await expect( editor.preview ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/activity/999?token=NOT-A-REAL-TOKEN'
		);

		await editor.toolbar
			.getByRole( 'button', { name: 'Edit URL', exact: true } )
			.click();
		await url.fill( 'https://www.strava.com/activities/1000' );
		await embed.click();
		await expect( editor.preview ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/activity/1000'
		);

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( page.getByTitle( 'Strava embed' ) ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/activity/1000'
		);
	} );

	test( 'the preview takes the height of Strava’s page', async ( {
		page,
		createPost,
		editor,
	} ) => {
		// Stands in for Strava's embed page, and sends the message with which that page announces its height.
		await page.route( 'https://strava-embeds.com/**', ( route ) =>
			route.fulfill( {
				contentType: 'text/html',
				body: `<script>parent.postMessage( [ '1111', 'BROADCAST_IFRAME_HEIGHT', 432 ], '*' );</script>`,
			} )
		);

		const postId = await createPost(
			stravaBlock( { url: 'https://www.strava.com/routes/1111' } )
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await expect( editor.preview ).toHaveCSS( 'height', '432px' );
	} );
} );

test.describe( 'Links that need more than a link', () => {
	test( 'an activity that isn’t public asks for the embed code', async ( {
		page,
		createPost,
		editor,
		storeStravaAnswer,
	} ) => {
		// Stands in for Strava's answer 403 to the server's question whether a link is enough for this activity.
		storeStravaAnswer(
			`block_for_strava_embed_status_${ md5( 'activity:1222' ) }`,
			'403'
		);

		const postId = await createPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
		await editor.pasteOnFirstLine(
			'https://www.strava.com/activities/1222'
		);

		await expect( editor.block.getByRole( 'status' ) ).toHaveText(
			/isn’t set to public visibility.+paste the embed code here/
		);
	} );

	test( 'a short link announces that the embed appears on the published page, and it does', async ( {
		page,
		createPost,
		editor,
		storeStravaAnswer,
	} ) => {
		const link = 'https://strava.app.link/not-a-real-link';
		// Stands in for the redirect with which Strava answers a request for the short link.
		storeStravaAnswer(
			`block_for_strava_resolved_${ md5( link ) }`,
			`array( 'type' => 'activity', 'id' => '1333' )`
		);
		const postId = await createPost();
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.pasteOnFirstLine( link );
		await expect( editor.block ).toContainText(
			'preview will appear on the published page'
		);
		await expect( editor.block ).toContainText( link );

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect( page.getByTitle( 'Strava embed' ) ).toHaveAttribute(
			'src',
			'https://strava-embeds.com/activity/1333'
		);
	} );

	test( 'other links get an explanation, and nothing on the published page', async ( {
		page,
		createPost,
		editor,
	} ) => {
		const postId = await createPost(
			stravaBlock( { url: 'https://www.strava.com/routes/1444' } )
		);
		await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );

		await editor.block.click();
		await editor.toolbar
			.getByRole( 'button', { name: 'Edit URL', exact: true } )
			.click();
		await editor.block
			.getByRole( 'textbox', { name: 'Embed URL' } )
			.fill( 'https://www.strava.com/clubs/1444' );
		await editor.block.getByRole( 'button', { name: 'Embed' } ).click();
		await expect( editor.block ).toContainText(
			'This URL is not a recognized Strava activity, route, or segment.'
		);

		await editor.save();
		await page.goto( `/?p=${ postId }` );
		await expect(
			page.getByRole( 'heading', { name: 'Morning ride', level: 1 } )
		).toBeVisible();
		await expect( page.getByRole( 'figure' ) ).toHaveCount( 0 );
	} );
} );

test( 'the published embed can’t take over the page or see its address, and needs no files from the plugin', async ( {
	page,
	createPost,
} ) => {
	const postId = await createPost(
		stravaBlock( { url: 'https://www.strava.com/activities/1555' } )
	);
	await page.goto( `/?p=${ postId }` );

	const embed = page.getByTitle( 'Strava embed' );
	await expect( embed ).toHaveAttribute(
		'sandbox',
		'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'
	);
	await expect( embed ).toHaveAttribute( 'referrerpolicy', 'origin' );
	await expect(
		page.locator(
			'[src*="/plugins/block-for-strava/"], [href*="/plugins/block-for-strava/"]'
		)
	).toHaveCount( 0 );
} );
