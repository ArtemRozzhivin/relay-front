import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { LogoMark } from './logo';

const shapes = (svg: Element) => ({
	viewBox: svg.getAttribute('viewBox'),
	lines: [...svg.querySelectorAll('path')].map((line) =>
		line.getAttribute('d'),
	),
	nodes: [...svg.querySelectorAll('circle')].map((node) =>
		['cx', 'cy', 'r'].map((name) => node.getAttribute(name)),
	),
});

describe('LogoMark', () => {
	it('WHEN the mark renders THEN its lines and nodes are the favicon’s, app/icon.svg', () => {
		const icon = new DOMParser().parseFromString(
			readFileSync(path.resolve(process.cwd(), 'app/icon.svg'), 'utf8'),
			'image/svg+xml',
		).documentElement;
		const { container } = render(<LogoMark />);
		const mark = container.querySelector('svg') ?? container;

		expect(shapes(icon).lines).toHaveLength(2);
		expect(shapes(mark)).toStrictEqual(shapes(icon));
	});
});
