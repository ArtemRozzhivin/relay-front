import { CATEGORY_LABELS } from '../config/product-labels';
import type { Category } from '../model/category';

export function categoryLabel(category: Category): string {
	// A category the API adds after this build has no label yet, so it shows as the API names it.
	return Object.hasOwn(CATEGORY_LABELS, category)
		? CATEGORY_LABELS[category]
		: String(category);
}
