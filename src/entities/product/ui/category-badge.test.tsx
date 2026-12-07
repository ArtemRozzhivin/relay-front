import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { CATEGORY_LABELS } from '../config/product-labels';
import { type Category, PRODUCT_CATEGORIES } from '../model/category';
import { CategoryBadge } from './category-badge';

describe('CategoryBadge', () => {
	it.each(PRODUCT_CATEGORIES)(
		'WHEN the category is %s THEN the badge reads its label from the one label map',
		(category) => {
			renderWithProviders(<CategoryBadge category={category} />);

			expect(screen.getByText(CATEGORY_LABELS[category])).toHaveAttribute(
				'data-slot',
				'badge',
			);
		},
	);

	it('WHEN the API sends a category this build doesn’t know THEN it is shown as it is', () => {
		renderWithProviders(
			<CategoryBadge category={'garden' as unknown as Category} />,
		);

		expect(screen.getByText('garden')).toBeInTheDocument();
	});
});
