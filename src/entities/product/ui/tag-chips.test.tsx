import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { TagChips } from './tag-chips';

describe('TagChips', () => {
	it('WHEN there are tags THEN each is a chip in a list named Tags, in the given order', () => {
		renderWithProviders(
			<TagChips tags={['running', 'lightweight', 'trail']} />,
		);

		const chips = within(screen.getByRole('list', { name: 'Tags' }))
			.getAllByRole('listitem')
			.map((item) => item.textContent);
		expect(chips).toStrictEqual(['running', 'lightweight', 'trail']);
	});

	it('WHEN the same tag comes twice THEN both chips show', () => {
		renderWithProviders(<TagChips tags={['mug', 'mug']} />);

		expect(screen.getAllByText('mug')).toHaveLength(2);
	});

	it('WHEN there are no tags THEN nothing renders', () => {
		const { container } = renderWithProviders(<TagChips tags={[]} />);

		expect(container).toBeEmptyDOMElement();
	});
});
