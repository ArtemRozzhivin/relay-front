import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import type { JobType } from '../model/job-type';
import { JobTypeLabel } from './job-type-label';

describe('JobTypeLabel', () => {
	it.each<[JobType, string]>([
		['import.csv', 'Import'],
		['ai.enrich', 'AI enrichment'],
		['image.process', 'Images'],
		['pipeline.finalize', 'Summary'],
		['MOCK', 'Mock job'],
		['CHARGE', 'Charge'],
	])('WHEN the type is %s THEN it reads %s (JOBS-02)', (type, label) => {
		renderWithProviders(<JobTypeLabel type={type} />);

		expect(screen.getByText(label)).toBeInTheDocument();
	});

	it('WHEN the API sends a type this build doesn’t know THEN it shows as named', () => {
		renderWithProviders(<JobTypeLabel type={'video.encode' as JobType} />);

		expect(screen.getByText('video.encode')).toBeInTheDocument();
	});

	it('WHEN the type is named like an object property THEN it still shows as named', () => {
		renderWithProviders(<JobTypeLabel type={'toString' as JobType} />);

		expect(screen.getByText('toString')).toBeInTheDocument();
	});
});
