import Link from 'next/link';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Badge, BADGE_TONES, CountBadge } from './badge';

const STATUS_TONES = BADGE_TONES.filter((tone) => tone !== 'neutral');

describe('Badge', () => {
	it.each(BADGE_TONES)(
		'WHEN the tone is %s THEN its label and an aria-hidden icon render',
		(tone) => {
			render(<Badge tone={tone}>Label for {tone}</Badge>);

			const badge = screen.getByText(`Label for ${tone}`);
			expect(badge).toHaveAttribute('data-tone', tone);
			const icon = badge.querySelector('svg');
			expect(icon).not.toBeNull();
			expect(icon).toHaveAttribute('aria-hidden', 'true');
		},
	);

	it.each(STATUS_TONES)(
		'WHEN the tone is %s THEN the badge uses that status token pair',
		(tone) => {
			render(<Badge tone={tone}>Status</Badge>);

			const badge = screen.getByText('Status');
			expect(badge).toHaveClass(
				`bg-status-${tone}`,
				`text-status-${tone}-foreground`,
			);
		},
	);

	it('WHEN the tone is running THEN only its icon spins, and only when motion is allowed', () => {
		render(
			<>
				{BADGE_TONES.map((tone) => (
					<Badge key={tone} tone={tone}>
						{tone}
					</Badge>
				))}
			</>,
		);

		for (const tone of BADGE_TONES) {
			const icon = screen.getByText(tone).querySelector('svg');
			if (tone === 'running') {
				expect(icon).toHaveClass('motion-safe:animate-spin');
			} else {
				expect(icon?.getAttribute('class') ?? '').not.toMatch(/animate-spin/);
			}
		}
	});

	it('WHEN there is no tone THEN the shadcn variant applies and no icon renders', () => {
		render(<Badge variant="secondary">import.csv</Badge>);

		const badge = screen.getByText('import.csv');
		expect(badge).toHaveAttribute('data-variant', 'secondary');
		expect(badge).toHaveClass('bg-secondary');
		expect(badge.querySelector('svg')).toBeNull();
	});

	it('WHEN a toned badge renders as its child link THEN the link keeps the label as its name and holds the icon', () => {
		render(
			<Badge tone="done" asChild>
				<Link href="/jobs/1">Done</Link>
			</Badge>,
		);

		const link = screen.getByRole('link', { name: 'Done' });
		expect(link).toHaveAttribute('data-tone', 'done');
		expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
	});
});

describe('CountBadge', () => {
	it('WHEN no tone is given THEN the count is muted, with no icon', () => {
		render(<CountBadge>0</CountBadge>);

		const count = screen.getByText('0');
		expect(count).toHaveClass('bg-muted', 'text-muted-foreground', 'h-5');
		expect(count.querySelector('svg')).toBeNull();
	});

	it('WHEN the tone is failed THEN it takes the failed status token pair, with no icon', () => {
		render(<CountBadge tone="failed">12</CountBadge>);

		const count = screen.getByText('12');
		expect(count).toHaveClass(
			'bg-status-failed',
			'text-status-failed-foreground',
		);
		expect(count).toHaveAttribute('data-tone', 'failed');
		expect(count.querySelector('svg')).toBeNull();
	});
});
