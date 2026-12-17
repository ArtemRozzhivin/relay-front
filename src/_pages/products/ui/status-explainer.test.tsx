import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StatusExplainer } from './status-explainer';

const PHOTO_NOTE =
	'The AI reads a product’s photo as well as its text, so an import enriches a product with an image only once its image is made, and a product whose photo is made or replaced reads “Not enriched yet” until it is enriched again.';

describe('StatusExplainer', () => {
	it('WHEN a product is pending THEN it says that a new photo sends it back to “Not enriched yet” and that an import enriches it after its image', () => {
		render(<StatusExplainer failed={false} pending />);

		expect(screen.getByText(/can also mean out of date/)).toBeInTheDocument();
		expect(screen.getByText(PHOTO_NOTE)).toBeInTheDocument();
	});

	it('WHEN nothing is pending THEN no word about photos', () => {
		render(<StatusExplainer failed pending={false} />);

		expect(
			screen.getByText(/tried again only by the next import/),
		).toBeInTheDocument();
		expect(screen.queryByText(PHOTO_NOTE)).not.toBeInTheDocument();
	});

	it('WHEN nothing failed or is pending THEN nothing', () => {
		const { container } = render(
			<StatusExplainer failed={false} pending={false} />,
		);

		expect(container).toBeEmptyDOMElement();
	});
});
