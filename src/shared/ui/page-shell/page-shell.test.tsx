import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PageHeader, PageShell } from './page-shell';

describe('PageShell', () => {
	it('WHEN given a title and a description THEN the main landmark opens with the level-1 heading and the description under it', () => {
		render(
			<PageShell title="Jobs" description="Every job your account started.">
				<p>Body</p>
			</PageShell>,
		);

		const main = screen.getByRole('main');
		expect(main).toHaveClass('pt-6');
		const heading = screen.getByRole('heading', { level: 1, name: 'Jobs' });
		expect(heading.nextElementSibling).toHaveTextContent(
			'Every job your account started.',
		);
		expect(main).toHaveTextContent(
			/^JobsEvery job your account started\.Body$/,
		);
	});

	it('WHEN no title is given THEN the page renders its own content with no heading added', () => {
		render(
			<PageShell>
				<p>Body</p>
			</PageShell>,
		);

		expect(screen.getByRole('main')).toHaveTextContent(/^Body$/);
		expect(screen.queryByRole('heading')).not.toBeInTheDocument();
	});

	it('WHEN a class name is given THEN it replaces the default gap between the blocks', () => {
		render(
			<PageShell title="Jobs" className="gap-4">
				<p>Body</p>
			</PageShell>,
		);

		const container = screen.getByText('Body').parentElement;
		expect(container).toHaveClass('flex', 'flex-col', 'gap-4');
		expect(container).not.toHaveClass('gap-6');
	});
});

describe('PageHeader', () => {
	it('WHEN given an action THEN it sits in the title row after the heading', () => {
		render(
			<PageHeader
				title="Imports"
				action={<button type="button">New</button>}
			/>,
		);

		const heading = screen.getByRole('heading', { level: 1, name: 'Imports' });
		const action = screen.getByRole('button', { name: 'New' });
		expect(action.closest('[data-slot="page-header"]')).toBe(
			heading.closest('[data-slot="page-header"]'),
		);
		expect(
			heading.compareDocumentPosition(action) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy();
	});

	it('WHEN given a status THEN it sits beside the heading, before the description', () => {
		render(
			<PageHeader
				title="Pipeline"
				status={<span>Running</span>}
				description="Started a minute ago."
			/>,
		);

		const heading = screen.getByRole('heading', { level: 1, name: 'Pipeline' });
		expect(heading.nextElementSibling).toHaveTextContent('Running');
		expect(heading.parentElement?.nextElementSibling).toHaveTextContent(
			'Started a minute ago.',
		);
	});

	it('WHEN given no description THEN only the heading renders', () => {
		const { container } = render(<PageHeader title="Account" />);

		expect(container).toHaveTextContent(/^Account$/);
		expect(container.querySelector('p')).toBeNull();
	});
});
