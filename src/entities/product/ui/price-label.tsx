import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import { formatPrice } from '../lib/format-price';
import type { Product } from '../model/product';

interface PriceLabelProps {
	priceCents: Product['priceCents'];
	currency: Product['currency'];
	locale?: string;
	className?: string;
}

export function PriceLabel({
	priceCents,
	currency,
	locale,
	className,
}: PriceLabelProps): JSX.Element {
	return (
		<Text as="span" className={cn('tabular-nums', className)}>
			{formatPrice({ priceCents, currency }, { locale })}
		</Text>
	);
}
