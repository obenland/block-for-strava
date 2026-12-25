import { test, expect } from '@playwright/test';

test( 'a Strava link in a paragraph can be transformed into an embed', async ( {
	page,
} ) => {
	await page.request.get( '/wp-login.php' );
	await page.request.post( '/wp-login.php', {
		form: { log: 'admin', pwd: 'password', testcookie: '1' },
	} );
	await page.goto( '/wp-admin/post-new.php' );
	await page.evaluate( () =>
		( window as any ).wp.data
			.dispatch( 'core/preferences' )
			.set( 'core/edit-post', 'welcomeGuide', false )
	);
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );

	await canvas.getByRole( 'document', { name: 'Add default block' } ).click();
	await page.keyboard.type( 'https://www.strava.com/segments/123' );
	// The toolbar is hidden while typing.
	await page.keyboard.press( 'Escape' );
	await page
		.getByRole( 'toolbar', { name: 'Block tools' } )
		.getByRole( 'button', { name: 'Paragraph', exact: true } )
		.click();
	await page
		.getByRole( 'menu', { name: 'Paragraph' } )
		.getByRole( 'menuitem', { name: 'Strava' } )
		.click();

	await expect( canvas.getByTitle( 'Strava embed' ) ).toHaveAttribute(
		'src',
		'https://strava-embeds.com/segment/123'
	);
} );
