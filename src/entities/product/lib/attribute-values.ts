import { AGE_GROUP_LABELS, GENDER_LABELS } from '../config/product-labels';
import type { ProductAttributes } from '../model/product';

export type AttributeValue = {
	key: keyof ProductAttributes;
	value: string;
};

const ATTRIBUTE_ORDER = [
	'brand',
	'color',
	'material',
	'size',
	'gender',
	'ageGroup',
] as const satisfies readonly (keyof ProductAttributes)[];

// A value the API adds after this build has no label yet, so it shows as the API names it.
const labelled = (labels: Record<string, string>, value: string): string =>
	Object.hasOwn(labels, value) ? labels[value] : value;

function attributeText(
	attributes: ProductAttributes,
	key: keyof ProductAttributes,
): string | null {
	switch (key) {
		case 'gender':
			return attributes.gender === null
				? null
				: labelled(GENDER_LABELS, attributes.gender);
		case 'ageGroup':
			return attributes.ageGroup === null
				? null
				: labelled(AGE_GROUP_LABELS, attributes.ageGroup);
		default:
			return attributes[key];
	}
}

export function attributeValues(
	attributes: ProductAttributes,
): AttributeValue[] {
	return ATTRIBUTE_ORDER.flatMap((key) => {
		const value = attributeText(attributes, key);
		return value === null ? [] : [{ key, value }];
	});
}
