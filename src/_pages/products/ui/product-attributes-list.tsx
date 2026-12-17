import type { JSX } from 'react';

import { attributeValues, type ProductAttributes } from '@/entities/product';

import { type Fact, FactList, H3, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

const COPY = PRODUCTS_COPY.details;

type ProductAttributesListProps = {
	attributes: ProductAttributes;
};

export function ProductAttributesList({
	attributes,
}: ProductAttributesListProps): JSX.Element {
	const facts: Fact[] = attributeValues(attributes).map(({ key, value }) => ({
		key,
		label: COPY.attributeLabels[key],
		value,
	}));

	return (
		<div className="flex flex-col gap-3">
			<H3>{COPY.attributes}</H3>
			{facts.length === 0 ? (
				<Text variant="secondary">{COPY.noAttributes}</Text>
			) : (
				<FactList facts={facts} className="lg:grid-cols-3" />
			)}
		</div>
	);
}
