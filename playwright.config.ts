import { defineConfig, devices } from '@playwright/test';

export default defineConfig( {
	testDir: './tests/e2e',
	fullyParallel: true,
	forbidOnly: !! process.env.CI,
	timeout: 60_000,
	expect: { timeout: 15_000 },
	// Each worker has its own user and posts. More of them aren't faster on GitHub.
	workers: 3,
	reporter: process.env.CI
		? [ [ 'list' ], [ 'html', { open: 'never' } ] ]
		: 'html',
	use: {
		baseURL: `http://localhost:${ process.env.WP_ENV_PORT ?? '8888' }`,
		permissions: [ 'clipboard-read', 'clipboard-write' ],
		trace: 'retain-on-failure',
		launchOptions: {
			// No test may wait for Strava or any other server.
			args: [
				'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
			],
		},
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices[ 'Desktop Chrome' ],
				// The block inserter only shows its preview in a wide window.
				viewport: { width: 1440, height: 900 },
			},
		},
	],
} );
