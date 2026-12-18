import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { cn } from './utils';

const GLOBALS_CSS = resolve(process.cwd(), 'src/app/styles/globals.css');

function bodyTextSizes(): string[] {
	const css = readFileSync(GLOBALS_CSS, 'utf8');
	return [...css.matchAll(/--text-(body-\w+)\s*:/g)].map((match) => match[1]);
}

const THEME_FAMILIES: Record<string, { prefix: string; stock: string }> = {
	'max-width': { prefix: 'max-w', stock: 'max-w-sm' },
	text: { prefix: 'text', stock: 'text-xs' },
	shadow: { prefix: 'shadow', stock: 'shadow-sm' },
	animate: { prefix: 'animate', stock: 'animate-spin' },
	color: { prefix: 'bg', stock: 'bg-white' },
	radius: { prefix: 'rounded', stock: 'rounded-none' },
	font: { prefix: 'font', stock: 'font-serif' },
};

function themeBlocks(css: string): string[] {
	const blocks: string[] = [];
	for (const match of css.matchAll(/@theme\b[^{]*\{/g)) {
		let depth = 1;
		let end = match.index + match[0].length;
		while (depth > 0 && end < css.length) {
			if (css[end] === '{') depth += 1;
			if (css[end] === '}') depth -= 1;
			end += 1;
		}
		blocks.push(css.slice(match.index + match[0].length, end - 1));
	}
	return blocks;
}

function themeTokens(): string[] {
	const css = readFileSync(GLOBALS_CSS, 'utf8');
	// A name with its own `--` (--text-title--line-height) sets a property of its token, not a class.
	return themeBlocks(css).flatMap((block) =>
		[...block.matchAll(/^\s*--([\w-]+)\s*:/gm)]
			.map((match) => match[1])
			.filter((name) => !name.includes('--')),
	);
}

function familyOf(token: string): string | undefined {
	return Object.keys(THEME_FAMILIES)
		.filter((family) => token.startsWith(`${family}-`))
		.sort((a, b) => b.length - a.length)[0];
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

	it('WHEN a heading size meets a colour THEN both are kept', () => {
		expect(cn('text-title', 'text-foreground')).toBe(
			'text-title text-foreground',
		);
		expect(cn('text-section', 'text-muted-foreground')).toBe(
			'text-section text-muted-foreground',
		);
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

	it('WHEN globals.css declares a theme token THEN cn merges its class with the stock class of its family', () => {
		const tokens = themeTokens();
		const unmapped = tokens.filter((token) => familyOf(token) === undefined);
		const unmerged = tokens.flatMap((token) => {
			const family = familyOf(token);
			if (family === undefined) return [];
			const { prefix, stock } = THEME_FAMILIES[family];
			const tokenClass = `${prefix}-${token.slice(family.length + 1)}`;
			return cn(stock, tokenClass) === tokenClass ? [] : [tokenClass];
		});

		expect(tokens.length).toBeGreaterThan(0);
		expect(unmapped).toStrictEqual([]);
		expect(unmerged).toStrictEqual([]);
	});

	it('WHEN max-w-container meets another max width THEN the later one wins', () => {
		expect(cn('max-w-container', 'max-w-container-sm')).toBe(
			'max-w-container-sm',
		);
		expect(cn('max-w-3xl', 'max-w-container')).toBe('max-w-container');
	});

	it('WHEN two colours meet THEN the later one wins, as before', () => {
		expect(cn('text-muted-foreground', 'text-foreground')).toBe(
			'text-foreground',
		);
	});
});
