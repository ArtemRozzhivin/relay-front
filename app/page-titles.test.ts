import type { Metadata } from 'next';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

const RENAMED = vi.hoisted(() => ' (renamed)');

vi.mock('next/font/google', () => ({
	Instrument_Sans: () => ({ variable: 'font-instrument-sans' }),
	Geist_Mono: () => ({ variable: 'font-geist-mono' }),
}));

// Renamed, so a route file that writes its title out instead of reading PAGE_TITLES fails.
vi.mock('@/shared/config', async (importOriginal) => {
	const original = await importOriginal<typeof import('@/shared/config')>();
	const rename = (titles: object): object =>
		Object.fromEntries(
			Object.entries(titles).map(([key, title]) => [
				key,
				typeof title === 'string' ? `${title}${RENAMED}` : rename(title),
			]),
		);
	return { ...original, PAGE_TITLES: rename(original.PAGE_TITLES) };
});

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));

const PARAM = '[param]';

type NamedRoute = { route: string; title: string };

const routeOfFile = (file: string): string =>
	`/${file
		.split(path.sep)
		.slice(0, -1)
		.filter((segment) => !/^\(.+\)$/.test(segment))
		.map((segment) => (/^\[.+\]$/.test(segment) ? PARAM : segment))
		.join('/')}`;

function namedRoutes(paths: object, titles: object): NamedRoute[] {
	return Object.entries(paths).flatMap(([key, value]): NamedRoute[] => {
		const title: unknown = titles[key as keyof typeof titles];
		if (typeof value === 'object') return namedRoutes(value, title as object);
		const route =
			typeof value === 'function'
				? decodeURIComponent((value as (id: string) => string)(PARAM))
				: String(value);
		return [{ route, title: String(title) }];
	});
}

const APP_FILES = readdirSync(APP_DIR, {
	recursive: true,
	encoding: 'utf8',
}).sort();

const ROUTE_FILES = APP_FILES.filter(
	(file) => path.basename(file) === 'page.tsx',
).map((file) => ({ file, route: routeOfFile(file) }));

const NOT_FOUND_FILES = APP_FILES.filter(
	(file) => path.basename(file) === 'not-found.tsx',
);

const NAMED_ROUTES = namedRoutes(ROUTING_PATH, PAGE_TITLES);

describe('page titles', () => {
	it('WHEN the root layout is read THEN it titles every page "{page} · Relay", and "Relay dashboard" without one', async () => {
		const { metadata } = await import('./layout');

		expect(metadata.title).toStrictEqual({
			default: 'Relay dashboard',
			template: '%s · Relay',
		});
	});

	it.each(ROUTE_FILES)(
		"WHEN the route file $file is read THEN its title is its page's name in PAGE_TITLES",
		async ({ file, route }) => {
			const named = NAMED_ROUTES.find((entry) => entry.route === route);
			expect(
				named,
				`${route} needs a ROUTING_PATH entry and its name in PAGE_TITLES`,
			).toBeDefined();
			expect(named?.title).toContain(RENAMED);

			const { metadata } = (await import(
				/* @vite-ignore */ path.join(APP_DIR, file)
			)) as { metadata?: Metadata };

			expect(metadata?.title).toBe(named?.title);
		},
	);

	it.each(NOT_FOUND_FILES)(
		"WHEN the not-found route file %s is read THEN its title is the 404's name in PAGE_TITLES",
		async (file) => {
			expect(PAGE_TITLES.NOT_FOUND).toContain(RENAMED);

			const { metadata } = (await import(
				/* @vite-ignore */ path.join(APP_DIR, file)
			)) as { metadata?: Metadata };

			expect(metadata?.title).toBe(PAGE_TITLES.NOT_FOUND);
		},
	);

	it('WHEN ROUTING_PATH is read THEN every page in it has a route file', () => {
		expect(ROUTE_FILES.map(({ route }) => route)).toEqual(
			expect.arrayContaining(NAMED_ROUTES.map(({ route }) => route)),
		);
	});

	it('WHEN PAGE_TITLES is read THEN no two pages share a name', () => {
		const titles = [
			...NAMED_ROUTES.map(({ title }) => title),
			PAGE_TITLES.NOT_FOUND,
		];

		expect(new Set(titles).size).toBe(titles.length);
	});
});
