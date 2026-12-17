import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { makeStore } from '@/app/store';

import { type Product, productApi } from '@/entities/product';

import { pageWithTotal } from '@/shared/api/msw';

import { product, productImage } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { OpenLargeImageLink } from './open-large-image-link';

const MINUTE = 60_000;
const LINK = 'Open the large image (opens in a new tab)';

// Far apart, so the shared minute clock of an earlier test never stands in for this one's time.
let now = new Date('2026-12-14T10:00:00.000Z').getTime();

const largeOf = ({ image }: Product): string =>
	image?.status === 'READY' ? image.large : 'no large image';

async function renderLink(item: Product, receivedAt: number | null) {
	const store = makeStore(signedInState());
	const cache = (next: Product, at: number) =>
		act(async () => {
			await store.dispatch(
				productApi.util.upsertQueryData(
					'getProducts',
					{},
					{
						pages: [{ ...pageWithTotal([next]), receivedAt: at }],
						pageParams: [null],
					},
				),
			);
			// RTK tells subscribers about a cache write on the next frame.
			vi.advanceTimersToNextFrame();
		});
	if (receivedAt !== null) await cache(item, receivedAt);

	const onExpired = vi.fn();
	const rendered = renderWithProviders(
		<OpenLargeImageLink
			productId={item.id}
			href={largeOf(item)}
			onExpired={onExpired}
		/>,
		{ store },
	);
	const show = (next: Product) =>
		rendered.rerender(
			<OpenLargeImageLink
				productId={next.id}
				href={largeOf(next)}
				onExpired={onExpired}
			/>,
		);
	return { onExpired, show, cache };
}

describe('OpenLargeImageLink', () => {
	beforeEach(() => {
		now += 24 * 60 * MINUTE;
		vi.useFakeTimers({
			toFake: [
				'Date',
				'setInterval',
				'clearInterval',
				'requestAnimationFrame',
				'cancelAnimationFrame',
			],
		});
		vi.setSystemTime(now);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN the product’s links arrived 54 minutes ago THEN the link opens its large image in a new tab, and no refetch is asked for', async () => {
		const item = product();
		const { onExpired } = await renderLink(item, now - 54 * MINUTE);

		const link = screen.getByRole('link', { name: LINK });
		expect(link).toHaveAttribute('href', largeOf(item));
		expect(link).toHaveAttribute('target', '_blank');
		expect(onExpired).not.toHaveBeenCalled();
	});

	it('WHEN the product’s links arrived 56 minutes ago THEN there is no link, and a refetch is asked for once', async () => {
		const { onExpired } = await renderLink(product(), now - 56 * MINUTE);

		expect(screen.queryByRole('link')).not.toBeInTheDocument();
		expect(onExpired).toHaveBeenCalledTimes(1);
	});

	it('WHEN the dialog stays open until the links are 55 minutes old THEN the link goes and a refetch is asked for, and once it lands the link is back with the new href', async () => {
		const item = product();
		const { onExpired, show, cache } = await renderLink(
			item,
			now - 54 * MINUTE,
		);
		expect(screen.getByRole('link', { name: LINK })).toBeInTheDocument();

		act(() => {
			vi.advanceTimersByTime(MINUTE);
		});

		expect(screen.queryByRole('link')).not.toBeInTheDocument();
		expect(onExpired).toHaveBeenCalledTimes(1);

		const refetched = { ...item, image: productImage('READY') };
		await cache(refetched, Date.now());
		show(refetched);

		expect(screen.getByRole('link', { name: LINK })).toHaveAttribute(
			'href',
			largeOf(refetched),
		);
		expect(largeOf(refetched)).not.toBe(largeOf(item));
		expect(onExpired).toHaveBeenCalledTimes(1);
	});

	it('WHEN the product is in no loaded page THEN there is no link', async () => {
		await renderLink(product(), null);

		expect(screen.queryByRole('link')).not.toBeInTheDocument();
	});
});
