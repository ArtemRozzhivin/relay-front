import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ViewerAvatar } from './viewer-avatar';

describe('ViewerAvatar', () => {
	it('WHEN given the viewer’s email THEN it shows the first letter, hidden from screen readers that read the email beside it', () => {
		const { container } = render(<ViewerAvatar email="ada@example.com" />);
		const avatar = container.firstElementChild;

		expect(avatar).toHaveTextContent('a');
		expect(avatar).toHaveAttribute('aria-hidden', 'true');
		expect(avatar).toHaveClass('size-6', 'uppercase');
	});

	it('WHEN the size is md THEN it is the larger avatar', () => {
		const { container } = render(
			<ViewerAvatar email="ada@example.com" size="md" />,
		);

		expect(container.firstElementChild).toHaveClass('size-10', 'text-body-md');
	});
});
