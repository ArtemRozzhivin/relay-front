import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Label } from '../label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from './select';

describe('Select', () => {
	it('WHEN rendered with a Label THEN the trigger is labelled', () => {
		render(
			<>
				<Label htmlFor="job-status">Status</Label>
				<Select>
					<SelectTrigger id="job-status">
						<SelectValue placeholder="Any status" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="RUNNING">Running</SelectItem>
					</SelectContent>
				</Select>
			</>,
		);

		expect(
			screen.getByRole('combobox', { name: 'Status' }),
		).toBeInTheDocument();
	});
});
