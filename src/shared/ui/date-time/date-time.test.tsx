import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { formatDateTime } from '@/shared/lib';

import { DateTime } from './date-time';

const ISO = '2026-12-01T09:00:04.750Z';

describe('DateTime', () => {
	it('WHEN an instant is shown THEN a time element carries it and reads it formatted', () => {
		const { container } = render(<DateTime iso={ISO} />);
		const time = container.querySelector('time');

		expect(time).toHaveAttribute('dateTime', ISO);
		expect(time).toHaveTextContent(formatDateTime(ISO));
	});
});
