import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

describe('Tabs', () => {
	it('WHEN ArrowRight is pressed on the first tab THEN focus moves to the next', async () => {
		const user = userEvent.setup();
		render(
			<Tabs defaultValue="jobs">
				<TabsList>
					<TabsTrigger value="jobs">Jobs</TabsTrigger>
					<TabsTrigger value="pipelines">Pipelines</TabsTrigger>
				</TabsList>
				<TabsContent value="jobs">Jobs panel</TabsContent>
				<TabsContent value="pipelines">Pipelines panel</TabsContent>
			</Tabs>,
		);

		await user.tab();
		expect(screen.getByRole('tab', { name: 'Jobs' })).toHaveFocus();

		await user.keyboard('{ArrowRight}');

		expect(screen.getByRole('tab', { name: 'Pipelines' })).toHaveFocus();
	});
});
