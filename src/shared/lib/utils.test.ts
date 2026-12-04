import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { cn } from './utils';

const GLOBALS_CSS = resolve(process.cwd(), 'src/app/styles/globals.css');

function bodyTextSizes(): string[] {
	const css = readFileSync(GLOBALS_CSS, 'utf8');
	return [...css.matchAll(/--text-(body-[\w-]+)\s*:/g)].map(
		(match) => match[1],
	);
}

describe('cn', () => {
	it('WHEN a body size meets a colour THEN both are kept (CCR-W1a-4)', () => {
		expect(cn('text-body-sm', 'text-muted-foreground')).toBe(
			'text-body-sm text-muted-foreground',
		);
	});

	it('WHEN a body size meets another font size THEN the later one wins', () => {
		expect(cn('text-body-sm', 'text-xs')).toBe('text-xs');
		expect(cn('text-xs', 'text-body-lg')).toBe('text-body-lg');
	});

	it('WHEN globals.css defines a text-body-* size THEN cn knows it as a size', () => {
		const sizes = bodyTextSizes();

		expect(sizes.length).toBeGreaterThan(0);
		for (const size of sizes) {
			expect(cn(`text-${size}`, 'text-muted-foreground')).toBe(
				`text-${size} text-muted-foreground`,
			);
		}
	});

	it('WHEN shadow-card meets a shadow size or colour THEN it is merged as a size', () => {
		expect(cn('shadow-card', 'shadow-sm')).toBe('shadow-sm');
		expect(cn('shadow-sm', 'shadow-card')).toBe('shadow-card');
		expect(cn('shadow-card', 'shadow-primary')).toBe(
			'shadow-card shadow-primary',
		);
	});

	it('WHEN two colours meet THEN the later one wins, as before', () => {
		expect(cn('text-muted-foreground', 'text-foreground')).toBe(
			'text-foreground',
		);
	});
});
