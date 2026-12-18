import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StatusExplainer } from './status-explainer';

const PHOTO_NOTE =
	'An import enriches a product with an image link only after trying its image: from its photo once it’s made, or from its text if the image failed.';

describe('StatusExplainer', () => {
	it('WHEN a product is pending THEN it says an import enriches it only after trying its image, from its text if the image failed', () => {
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
