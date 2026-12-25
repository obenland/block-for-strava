/**
 * Vitest configuration for Block for Strava.
 */

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Resolves the path of a WordPress package mock.
 *
 * @param {string} file Mock file name.
 * @return {string} Absolute path.
 */
const mock = ( file ) =>
	fileURLToPath(
		new URL( `./tests/js/__mocks__/${ file }`, import.meta.url )
	);

export default defineConfig( {
	resolve: {
		alias: {
			'@wordpress/blocks': mock( 'wordpress-blocks.ts' ),
			'@wordpress/block-editor': mock( 'wordpress-block-editor.tsx' ),
			'@wordpress/components': mock( 'wordpress-components.tsx' ),
			'@wordpress/api-fetch': mock( 'wordpress-api-fetch.ts' ),
			'@wordpress/data': mock( 'wordpress-data.ts' ),
		},
	},
	test: {
		include: [ 'tests/js/**/*.test.{ts,tsx}' ],
		environment: 'jsdom',
		restoreMocks: true,
		setupFiles: [ './tests/js/setup.ts' ],
		coverage: {
			include: [ 'src/**/*.{ts,tsx}' ],
			exclude: [ 'src/**/*.d.ts' ],
			reportsDirectory: 'coverage/js',
			reporter: [ 'text', 'lcov', 'json-summary' ],
			thresholds: { 100: true },
		},
	},
} );
