'use client';

import { type JSX, useEffect } from 'react';

import { useProductLinksFresh } from '@/entities/product';

import { Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

const COPY = PRODUCTS_COPY.details;

type OpenLargeImageLinkProps = {
	productId: string;
	href: string;
	onExpired: () => void;
};

export function OpenLargeImageLink({
	productId,
	href,
	onExpired,
}: OpenLargeImageLinkProps): JSX.Element | null {
	const fresh = useProductLinksFresh(productId, href);

	// A cached medium image never fails, so nothing else would notice that this link expired.
	useEffect(() => {
		if (!fresh) onExpired();
	}, [fresh, onExpired]);

	if (!fresh) return null;

	return (
		<Text as="span" size="sm">
			<a
				href={href}
				target="_blank"
				rel="noreferrer"
				className="font-medium text-primary-text underline-offset-4 hover:underline"
			>
				{COPY.openLarge}
				<span className="sr-only">{COPY.newTab}</span>
			</a>
		</Text>
	);
}
