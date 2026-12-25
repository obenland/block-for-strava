import { vi } from 'vitest';

export const registerBlockType = vi.fn();

export const registerBlockVariation = vi.fn();

export const createBlock = vi.fn(
	( name: string, attributes: Record< string, unknown > = {} ) => ( {
		name,
		attributes,
		clientId: 'mock-client-id',
		innerBlocks: [],
		isValid: true,
	} )
);
