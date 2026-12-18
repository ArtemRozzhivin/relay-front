import type { ProductAttributes } from '../model/product';
import { ageGroupLabel, genderLabel } from './value-label';

type AttributeKey = keyof ProductAttributes;

export type AttributeValue = {
	key: AttributeKey;
	value: string;
};

const asIs = (value: string): string => value;

// Its key order is the order the attributes show in.
const ATTRIBUTE_TEXT: {
	[K in AttributeKey]: (value: NonNullable<ProductAttributes[K]>) => string;
} = {
	brand: asIs,
	color: asIs,
	material: asIs,
	size: asIs,
	gender: genderLabel,
	ageGroup: ageGroupLabel,
};

function attributeValue<K extends AttributeKey>(
	attributes: ProductAttributes,
	key: K,
): AttributeValue[] {
	const value = attributes[key];
	return value === null ? [] : [{ key, value: ATTRIBUTE_TEXT[key](value) }];
}

export function attributeValues(
	attributes: ProductAttributes,
): AttributeValue[] {
	return (Object.keys(ATTRIBUTE_TEXT) as AttributeKey[]).flatMap((key) =>
		attributeValue(attributes, key),
	);
}
