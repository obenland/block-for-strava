import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi, type MockInstance } from 'vitest';

declare global {
	var IS_REACT_ACT_ENVIRONMENT: boolean;
}

// Makes React warn about state updates outside `act()`.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Any console output fails the test, so React warnings can't go unnoticed.
let consoleSpies: MockInstance[];

beforeEach( () => {
	consoleSpies = ( [ 'error', 'info', 'log', 'warn' ] as const ).map(
		( method ) => vi.spyOn( console, method ).mockImplementation( () => {} )
	);
} );

afterEach( () => {
	cleanup();
	consoleSpies.forEach( ( spy ) => expect( spy ).not.toHaveBeenCalled() );
} );
