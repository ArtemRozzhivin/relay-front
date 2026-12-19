import type { JSX } from 'react';

import { attributeValues, type ProductAttributes } from '@/entities/product';

import { cn } from '@/shared/lib';
import { type Fact, FactList, H3, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

const COPY = PRODUCTS_COPY.details;

type ProductAttributesListProps = {
	attributes: ProductAttributes;
	className?: string;
};

export function ProductAttributesList({
	attributes,
	className,
}: ProductAttributesListProps): JSX.Element {
	const facts: Fact[] = attributeValues(attributes).map(({ key, value }) => ({
		key,
		label: COPY.attributeLabels[key],
		value,
	}));

	return (
		<section className={cn('flex flex-col gap-3', className)}>
			<H3>{COPY.attributes}</H3>
			{facts.length === 0 ? (
				<Text variant="secondary">{COPY.noAttributes}</Text>
			) : (
				<FactList facts={facts} className="lg:grid-cols-3" />
			)}
		</section>
	);
}
