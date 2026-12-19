import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { BADGE_TONES } from './badge';

const GLOBALS_CSS = path.resolve(process.cwd(), 'src/app/styles/globals.css');
const SHARED_UI = path.resolve(process.cwd(), 'src/shared/ui');
const AA_SMALL_TEXT = 4.5;
const AA_NON_TEXT = 3;
const SURFACES = ['--background', '--card', '--popover', '--muted'];
// An invalid control draws its edge in --destructive-text, a checked one in --primary-text.
const CONTROL_EDGES = [
	'--control-border',
	'--destructive-text',
	'--primary-text',
];
const NON_TEXT_PAIRS: Array<[string, string]> = [
	...[...SURFACES, '--accent'].map((surface): [string, string] => [
		surface,
		'--ring',
	]),
	['--sidebar', '--sidebar-ring'],
	['--sidebar-accent', '--sidebar-ring'],
	...SURFACES.flatMap((surface) =>
		CONTROL_EDGES.map((edge): [string, string] => [surface, edge]),
	),
];
// The relay track's marks on its card (and a hovered row): nodes, lines, the running node's edge,
// and the glyphs cut out of a node in the card's colour, the same pair the other way round.
const TRACK_SURFACES = ['--card', '--muted'];
const TRACK_MARKS = [
	'--success-text',
	'--destructive-text',
	'--muted-foreground',
	'--control-border',
	'--signal-text',
];
const TRACK_PAIRS: Array<[string, string]> = TRACK_SURFACES.flatMap((surface) =>
	TRACK_MARKS.map((mark): [string, string] => [surface, mark]),
);
const EDGED_CONTROLS = [
	'input',
	'textarea',
	'select',
	'checkbox',
	'button',
	'badge',
	'tabs',
];
const STATE_EDGE_CLASS =
	/(?:aria-invalid|data-checked|data-active):(?:[\w-]+:)*border-([\w/-]+)/g;

type Tokens = Map<string, string>;
type Rgb = [number, number, number];

const css = readFileSync(GLOBALS_CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function readTokens(selector: string): Tokens {
	const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const block = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
	if (!block) throw new Error(`globals.css has no "${selector}" block`);
	const tokens: Tokens = new Map();
	for (const [, name, value] of block[1].matchAll(
		/(--[\w-]+)\s*:\s*([^;]+);/g,
	)) {
		// Prettier may wrap a long var( … ) over lines: fold it back to one form.
		const normalised = value
			.replace(/\s+/g, ' ')
			.replace(/\(\s+/g, '(')
			.replace(/\s+\)/g, ')')
			.trim();
		tokens.set(name, normalised);
	}
	return tokens;
}

const rootTokens = readTokens(':root');
const darkOnlyTokens = readTokens('.dark');
const darkTokens: Tokens = new Map([...rootTokens, ...darkOnlyTokens]);
const themeInline = readTokens('@theme inline');

function resolve(tokens: Tokens, name: string): string {
	const value = tokens.get(name);
	if (value === undefined) throw new Error(`${name} is not declared`);
	const reference = /^var\(\s*(--[\w-]+)\s*\)$/.exec(value);
	return reference ? resolve(tokens, reference[1]) : value;
}

const BUTTON = "[data-slot='button']";
const BUTTON_COLORS = [
	'primary',
	...[
		...css.matchAll(/\[data-slot='button'\]\[data-color='([\w-]+)'\]\s*\{/g),
	].map(([, color]) => color),
];

function buttonTokens(theme: Tokens, color: string): Tokens {
	const own =
		color === 'primary'
			? new Map()
			: readTokens(`${BUTTON}[data-color='${color}']`);
	return new Map([...theme, ...readTokens(BUTTON), ...own]);
}

function parseOklch(value: string): { l: number; c: number; h: number } {
	const match =
		/^oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+|none)\s*(?:\/\s*([\d.]+%?))?\s*\)$/.exec(
			value,
		);
	if (!match) throw new Error(`Not a literal oklch() colour: ${value}`);
	const [, l, c, h, alpha] = match;
	if (alpha !== undefined) {
		throw new Error(
			`${value} is translucent: its contrast depends on what lies under it`,
		);
	}
	return {
		l: l.endsWith('%') ? parseFloat(l) / 100 : parseFloat(l),
		// CSS Color 4: 100% chroma is 0.4.
		c: c.endsWith('%') ? (parseFloat(c) / 100) * 0.4 : parseFloat(c),
		h: h === 'none' ? 0 : parseFloat(h),
	};
}

// Clips to the gamut; browsers reduce chroma instead, a few hundredths of a ratio apart here.
function oklchToSrgb(value: string): Rgb {
	const { l, c, h } = parseOklch(value);
	const hue = (h * Math.PI) / 180;
	const a = c * Math.cos(hue);
	const b = c * Math.sin(hue);

	const lms = [
		(l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
		(l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
		(l - 0.0894841775 * a - 1.291485548 * b) ** 3,
	];
	const linear: Rgb = [
		4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
		-1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
		-0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
	];

	return linear.map((channel) => {
		const clipped = Math.min(1, Math.max(0, channel));
		return clipped <= 0.0031308
			? 12.92 * clipped
			: 1.055 * clipped ** (1 / 2.4) - 0.055;
	}) as Rgb;
}

function luminance(rgb: Rgb): number {
	const [r, g, b] = rgb.map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
	);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: string, second: string): number {
	const [lighter, darker] = [
		luminance(oklchToSrgb(first)),
		luminance(oklchToSrgb(second)),
	].sort((x, y) => y - x);
	return (lighter + 0.05) / (darker + 0.05);
}

function hoverFill(button: Tokens): string {
	const hover = button.get('--btn-bg-hover') ?? '';
	if (/^var\(\s*--[\w-]+\s*\)$/.test(hover)) {
		return resolve(button, '--btn-bg-hover');
	}
	const mix =
		/^color-mix\(in oklch, var\(--btn-bg\) ([\d.]+)%, oklch\(0 0 none\)\)$/.exec(
			hover,
		);
	if (!mix) {
		throw new Error(
			'--btn-bg-hover is neither a token nor --btn-bg darkened with black: teach the guard to read it',
		);
	}
	const share = Number(mix[1]) / 100;
	const { l, c, h } = parseOklch(resolve(button, '--btn-bg'));
	return `oklch(${l * share} ${c * share} ${h})`;
}

function pairsOf(tokens: Tokens): Array<[string, string]> {
	const pairs = new Map<string, [string, string]>();
	const add = (surface: string, text: string): void => {
		pairs.set(`${surface}|${text}`, [surface, text]);
	};

	for (const name of tokens.keys()) {
		if (name === '--foreground') add('--background', name);
		else if (name.endsWith('-foreground')) {
			const fill = name.slice(0, -'-foreground'.length);
			if (tokens.has(fill)) add(fill, name);
		}
		if (name.endsWith('-text') || name === '--muted-foreground') {
			for (const surface of SURFACES) add(surface, name);
		}
	}
	return [...pairs.values()];
}

describe('the OKLCH → sRGB conversion', () => {
	it('WHEN oklch(1 0 0) is converted THEN it is white', () => {
		oklchToSrgb('oklch(1 0 0)').forEach((channel) =>
			expect(channel).toBeCloseTo(1, 3),
		);
	});

	it('WHEN the OKLCH of sRGB red is converted THEN it is #ff0000', () => {
		const [r, g, b] = oklchToSrgb('oklch(62.8% 0.2577 29.23)').map((channel) =>
			Math.round(channel * 255),
		);
		expect([r, g, b]).toEqual([255, 0, 0]);
	});

	it('WHEN white is measured against black THEN the ratio is 21:1', () => {
		expect(contrast('oklch(1 0 0)', 'oklch(0 0 0)')).toBeCloseTo(21, 5);
	});
});

describe.each([
	[':root', rootTokens],
	['.dark', darkTokens],
])('the %s palette', (_theme, tokens) => {
	it('WHEN its pairs are collected THEN the fills, text tokens and seven statuses are among them', () => {
		const keys = pairsOf(tokens).map(([surface, text]) => `${surface} ${text}`);

		expect(keys).toEqual(
			expect.arrayContaining([
				'--background --foreground',
				'--background --muted-foreground',
				'--primary --primary-foreground',
				'--background --primary-text',
				'--destructive --destructive-foreground',
				'--success --success-foreground',
				'--signal --signal-foreground',
				'--background --signal-text',
				'--card --signal-text',
				'--muted --signal-text',
				'--sidebar-accent --sidebar-accent-foreground',
				...BADGE_TONES.filter((tone) => tone !== 'neutral').map(
					(tone) => `--status-${tone} --status-${tone}-foreground`,
				),
			]),
		);
	});

	it.each(pairsOf(tokens))(
		`WHEN %s is under %s THEN the contrast is at least ${AA_SMALL_TEXT}:1`,
		(surface, text) => {
			expect(
				contrast(resolve(tokens, surface), resolve(tokens, text)),
			).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
		},
	);

	it.each(NON_TEXT_PAIRS)(
		`WHEN %s is next to %s THEN the contrast is at least ${AA_NON_TEXT}:1`,
		(surface, indicator) => {
			expect(
				contrast(resolve(tokens, surface), resolve(tokens, indicator)),
			).toBeGreaterThanOrEqual(AA_NON_TEXT);
		},
	);

	it.each(TRACK_PAIRS)(
		`WHEN the relay track draws on %s in %s THEN the mark keeps at least ${AA_NON_TEXT}:1`,
		(surface, mark) => {
			expect(
				contrast(resolve(tokens, surface), resolve(tokens, mark)),
			).toBeGreaterThanOrEqual(AA_NON_TEXT);
		},
	);

	it.each(BUTTON_COLORS)(
		`WHEN a solid %s button is at rest or hovered THEN its label keeps at least ${AA_SMALL_TEXT}:1`,
		(color) => {
			const button = buttonTokens(tokens, color);
			const label = resolve(button, '--btn-fg');

			expect(
				contrast(resolve(button, '--btn-bg'), label),
			).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
			expect(contrast(hoverFill(button), label)).toBeGreaterThanOrEqual(
				AA_SMALL_TEXT,
			);
		},
	);
});

describe('the status tones', () => {
	it.each(BADGE_TONES.filter((tone) => tone !== 'neutral'))(
		'WHEN the badge has the %s tone THEN both themes declare it and @theme inline maps it',
		(tone) => {
			for (const name of [`--status-${tone}`, `--status-${tone}-foreground`]) {
				expect(rootTokens.has(name)).toBe(true);
				expect(darkOnlyTokens.has(name)).toBe(true);
				expect(themeInline.get(name.replace('--', '--color-'))).toBe(
					`var(${name})`,
				);
			}
		},
	);
});

describe('the control edges', () => {
	it.each(EDGED_CONTROLS)(
		'WHEN %s marks a control invalid, checked or selected THEN its edge is a guarded edge token, never a translucent one',
		(control) => {
			const source = readFileSync(
				path.join(SHARED_UI, control, `${control}.tsx`),
				'utf8',
			);
			const edges = [...source.matchAll(STATE_EDGE_CLASS)]
				.map(([, token]) => `--${token}`)
				.filter((edge) => edge !== '--transparent');

			expect(edges).not.toHaveLength(0);
			for (const edge of edges) expect(CONTROL_EDGES).toContain(edge);
		},
	);
});

describe('the relay track', () => {
	it('WHEN it paints a node, a line or a glyph THEN the colour is a guarded mark, the card, or the amber the running node edges', () => {
		const source = readFileSync(
			path.resolve(
				process.cwd(),
				'src/widgets/pipeline-stages/ui/relay-track.tsx',
			),
			'utf8',
		);
		const paints = new Set(
			[...source.matchAll(/\b(?:fill|stroke)-([a-z][\w-]*)/g)]
				.map(([, token]) => token)
				.filter((token) => !['none', 'card', 'signal'].includes(token)),
		);

		expect(paints.size).toBeGreaterThan(0);
		for (const token of paints) expect(TRACK_MARKS).toContain(`--${token}`);
	});
});

describe('the solid button', () => {
	it('WHEN it is hovered THEN it paints the --btn-bg-hover fill the palettes are checked with', () => {
		const source = readFileSync(
			path.join(SHARED_UI, 'button', 'button.tsx'),
			'utf8',
		);

		expect(source).toContain('hover:bg-(--btn-bg-hover)');
		expect(source).not.toMatch(/hover:bg-\(--btn-bg\)\//);
	});
});
