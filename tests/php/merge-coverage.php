<?php
/**
 * Coverage merger.
 *
 * Combines coverage dumps, such as those from `phpunit --coverage-php`, into
 * one Clover XML report plus a text summary emitted on stdout for the CI job
 * to capture, and fails below 100%.
 *
 * Usage: php tests/php/merge-coverage.php <out.xml> <file.cov>...
 *
 * @package BlockForStrava
 */

declare( strict_types = 1 );

require dirname( __DIR__, 2 ) . '/vendor/autoload.php';

$coverage = require $argv[2];

foreach ( array_slice( $argv, 3 ) as $coverage_file ) {
	$coverage->merge( require $coverage_file );
}

( new \SebastianBergmann\CodeCoverage\Report\Clover() )->process( $coverage, $argv[1] );
// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Plain-text coverage summary emitted to stdout.
echo ( new \SebastianBergmann\CodeCoverage\Report\Text( 50, 90, true, false ) )->process( $coverage );

if ( $coverage->getReport()->percentageOfExecutedLines()->asFloat() < 100 ) {
	fwrite( STDERR, "Coverage is below 100%, see {$argv[1]} for the uncovered lines.\n" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite -- CLI helper, WP_Filesystem isn't bootstrapped.
	exit( 1 );
}
