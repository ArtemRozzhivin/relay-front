import {
	AGE_GROUP_LABELS,
	CATEGORY_LABELS,
	GENDER_LABELS,
} from '../config/product-labels';
import type { Category } from '../model/category';
import type { AgeGroup, Gender } from '../model/product';

// A value the API adds after this build has no label yet, so it shows as the API names it.
const labelOrRaw = <T extends string>(
	labels: Record<T, string>,
	value: T,
): string => (Object.hasOwn(labels, value) ? labels[value] : String(value));

export const categoryLabel = (category: Category): string =>
	labelOrRaw(CATEGORY_LABELS, category);

export const genderLabel = (gender: Gender): string =>
	labelOrRaw(GENDER_LABELS, gender);

export const ageGroupLabel = (ageGroup: AgeGroup): string =>
	labelOrRaw(AGE_GROUP_LABELS, ageGroup);
