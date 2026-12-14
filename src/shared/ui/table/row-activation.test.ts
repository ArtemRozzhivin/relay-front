import type { MouseEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { rowActivation } from './row-activation';

function clickOn(
	target: Element,
	init: Partial<
		Pick<MouseEvent, 'button' | 'ctrlKey' | 'metaKey' | 'shiftKey'>
	> = {},
): MouseEvent<Element> {
	return {
		target,
		button: 0,
		ctrlKey: false,
		metaKey: false,
		shiftKey: false,
		...init,
	} as unknown as MouseEvent<Element>;
}

function row(): Record<'cell' | 'link' | 'inLink' | 'button', Element> {
	const tr = document.createElement('tr');
	tr.innerHTML =
		'<td>text</td><td><a href="/x"><span>in</span></a></td><td><button>b</button></td>';
	const find = (selector: string) => tr.querySelector(selector) as Element;
	return {
		cell: find('td'),
		link: find('a'),
		inLink: find('a span'),
		button: find('button'),
	};
}

describe('rowActivation', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('WHEN a plain cell is clicked THEN the row opens here', () => {
		expect(rowActivation(clickOn(row().cell))).toBe('here');
	});

	it.each([
		['Ctrl', { ctrlKey: true }],
		['Cmd', { metaKey: true }],
		['Shift', { shiftKey: true }],
		['middle-button', { button: 1 }],
	])(
		'WHEN a plain cell is %s-clicked THEN the row opens in a new tab',
		(_, init) => {
			expect(rowActivation(clickOn(row().cell, init))).toBe('new-tab');
		},
	);

	it('WHEN a cell is right-clicked THEN nothing opens', () => {
		expect(rowActivation(clickOn(row().cell, { button: 2 }))).toBe('none');
	});

	it('WHEN a link, a button or something inside them is clicked THEN the row leaves it to them', () => {
		const { link, inLink, button } = row();

		expect(rowActivation(clickOn(link, { ctrlKey: true }))).toBe('none');
		expect(rowActivation(clickOn(inLink))).toBe('none');
		expect(rowActivation(clickOn(button))).toBe('none');
	});

	it('WHEN the click ends a text selection THEN nothing opens', () => {
		vi.spyOn(window, 'getSelection').mockReturnValue({
			isCollapsed: false,
		} as Selection);

		expect(rowActivation(clickOn(row().cell))).toBe('none');
	});
});
