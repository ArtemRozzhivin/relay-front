import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http } from 'msw';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';

import type { Job } from '@/entities/job';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { job } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { JobsPage } from './jobs';

const flags = vi.hoisted(() => ({ testJobTypes: true }));

vi.mock('@/shared/config', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/shared/config')>()),
	get TEST_JOB_TYPES_ENABLED() {
		return flags.testJobTypes;
	},
}));

afterEach(() => {
	flags.testJobTypes = true;
});

type Answer = { items: Job[]; next?: string | null };

function answerJobs(
	answer: (params: URLSearchParams) => Answer = () => ({ items: [job()] }),
): string[] {
	const searches: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const url = new URL(request.url);
			searches.push(url.search);
			const { items, next = null } = answer(url.searchParams);
			return ok(page(items, next));
		}),
	);
	return searches;
}

function renderPage(searchParams = '') {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const user = userEvent.setup();
	const view = renderWithProviders(<JobsPage />, {
		searchParams,
		onUrlUpdate,
	});
	return { ...view, user, onUrlUpdate };
}

function lastUrl(onUrlUpdate: Mock<OnUrlUpdateFunction>) {
	return onUrlUpdate.mock.lastCall?.[0].searchParams.toString();
}

const filter = (name: 'Status' | 'Type') =>
	screen.getByRole('combobox', { name });

async function pick(
	user: UserEvent,
	name: 'Status' | 'Type',
	option: string,
): Promise<void> {
	await user.click(filter(name));
	await user.click(await screen.findByRole('option', { name: option }));
}

async function optionsOf(user: UserEvent, name: 'Status' | 'Type') {
	await user.click(filter(name));
	const listbox = await screen.findByRole('listbox');
	const options = within(listbox)
		.getAllByRole('option')
		.map((option) => option.textContent);
	await user.keyboard('{Escape}');
	return options;
}

describe('JobsPage', () => {
	it('WHEN the page opens without filters THEN the jobs are asked with no filter and both filters read Any (JOBS-01)', async () => {
		const searches = answerJobs();

		renderPage();

		expect(await screen.findByText('Mock job')).toBeInTheDocument();
		expect(searches).toStrictEqual(['']);
		expect(filter('Status')).toHaveTextContent('Any status');
		expect(filter('Type')).toHaveTextContent('Any type');
	});

	it('WHEN the URL holds ?status=DEAD_LETTERED THEN the list is asked with it and the Status filter reads Failed (JOBS-01, X-URL-01)', async () => {
		const searches = answerJobs();

		renderPage('?status=DEAD_LETTERED');

		await screen.findByText('Mock job');
		expect(searches).toStrictEqual(['?status=DEAD_LETTERED']);
		expect(filter('Status')).toHaveTextContent('Failed');
	});

	it('WHEN the URL holds a status and a type THEN both are sent, one of each (JOBS-01, X-URL-01)', async () => {
		const searches = answerJobs();

		renderPage('?status=RUNNING&type=import.csv');

		await screen.findByText('Mock job');
		expect(searches).toStrictEqual(['?status=RUNNING&type=import.csv']);
		expect(filter('Status')).toHaveTextContent('Running');
		expect(filter('Type')).toHaveTextContent('Import');
	});

	it.each([
		'?status=bogus',
		'?status=FAILED',
		'?status=dead_lettered',
		'?status=',
		'?type=csv',
		'?type=MOCK,CHARGE',
		'?status=bogus&type=nope',
	])(
		'WHEN the URL holds an unknown value (%s) THEN nothing is sent for it and the filters read Any (X-URL-01)',
		async (search) => {
			const searches = answerJobs();

			renderPage(search);

			await screen.findByText('Mock job');
			expect(searches).toStrictEqual(['']);
			expect(filter('Status')).toHaveTextContent('Any status');
			expect(filter('Type')).toHaveTextContent('Any type');
		},
	);

	it('WHEN one URL value is unknown and the other known THEN only the known one is sent (X-URL-01)', async () => {
		const searches = answerJobs();

		renderPage('?status=bogus&type=CHARGE');

		await screen.findByText('Mock job');
		expect(searches).toStrictEqual(['?type=CHARGE']);
	});

	it('WHEN the Status filter opens THEN it offers Any status and the five statuses by their UI names, with no Retrying (JOBS-05)', async () => {
		answerJobs();
		const { user } = renderPage();
		await screen.findByText('Mock job');

		expect(await optionsOf(user, 'Status')).toStrictEqual([
			'Any status',
			'Waiting',
			'Running',
			'Done',
			'Failed',
			'Cancelled',
		]);
	});

	it('WHEN the Type filter opens THEN it offers Any type and the six job types by their labels (JOBS-05)', async () => {
		answerJobs();
		const { user } = renderPage();
		await screen.findByText('Mock job');

		expect(await optionsOf(user, 'Type')).toStrictEqual([
			'Any type',
			'Mock job',
			'Charge',
			'Import',
			'Images',
			'AI enrichment',
			'Summary',
		]);
	});

	it('WHEN a type is picked THEN the URL gets it and the list is asked again from its first page with it (JOBS-01, X-URL-01)', async () => {
		const searches = answerJobs(() => ({
			items: [job({ type: 'CHARGE' })],
			next: 'c1',
		}));
		const { user, onUrlUpdate } = renderPage('?status=RUNNING');
		await screen.findByText('Charge');

		await pick(user, 'Type', 'Charge');

		await waitFor(() =>
			expect(lastUrl(onUrlUpdate)).toBe('status=RUNNING&type=CHARGE'),
		);
		await waitFor(() =>
			expect(searches).toStrictEqual([
				'?status=RUNNING',
				'?status=RUNNING&type=CHARGE',
			]),
		);
		expect(filter('Type')).toHaveTextContent('Charge');
	});

	it('WHEN a filter is picked THEN its results are read out once they load, and the first list was not', async () => {
		answerJobs((params) =>
			params.has('type')
				? { items: [] }
				: { items: [job(), job()], next: 'c1' },
		);
		const { user } = renderPage();
		await screen.findAllByText('Mock job');
		expect(screen.queryByText(/shown/)).toBeNull();

		await pick(user, 'Type', 'Charge');

		expect(await screen.findByText('No jobs to show.')).toHaveAttribute(
			'role',
			'status',
		);

		await pick(user, 'Type', 'Any type');

		expect(
			await screen.findByText('2 jobs shown, more to load.'),
		).toHaveAttribute('role', 'status');
	});

	it('WHEN Failed is picked THEN the URL and the request carry DEAD_LETTERED (JOBS-05, X-URL-01)', async () => {
		const searches = answerJobs();
		const { user, onUrlUpdate } = renderPage();
		await screen.findByText('Mock job');

		await pick(user, 'Status', 'Failed');

		await waitFor(() =>
			expect(lastUrl(onUrlUpdate)).toBe('status=DEAD_LETTERED'),
		);
		await waitFor(() =>
			expect(searches).toStrictEqual(['', '?status=DEAD_LETTERED']),
		);
	});

	it('WHEN Any status is picked THEN the status leaves the URL and is no longer sent (X-URL-01)', async () => {
		const searches = answerJobs();
		const { user, onUrlUpdate } = renderPage('?status=QUEUED&type=MOCK');
		await screen.findByText('Mock job');

		await pick(user, 'Status', 'Any status');

		await waitFor(() => expect(lastUrl(onUrlUpdate)).toBe('type=MOCK'));
		await waitFor(() =>
			expect(searches).toStrictEqual([
				'?status=QUEUED&type=MOCK',
				'?type=MOCK',
			]),
		);
	});

	it('WHEN Load more is clicked under a filter THEN the next page keeps the filter (JOBS-01)', async () => {
		const searches = answerJobs((params) =>
			params.has('cursor')
				? { items: [job({ type: 'CHARGE' })] }
				: { items: [job({ type: 'MOCK' })], next: 'c1' },
		);
		const { user } = renderPage('?status=SUCCEEDED');
		await screen.findByText('Mock job');

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		expect(await screen.findByText('Charge')).toBeInTheDocument();
		expect(searches).toStrictEqual([
			'?status=SUCCEEDED',
			'?status=SUCCEEDED&cursor=c1',
		]);
	});

	it('WHEN jobs show THEN no total is written (JOBS-01, JOBS-07)', async () => {
		answerJobs(() => ({ items: [job(), job()], next: 'c1' }));

		const { container } = renderPage();

		await screen.findAllByText('Mock job');
		expect(container).not.toHaveTextContent(/\bof \d+ jobs\b|showing|total/i);
	});

	it('WHEN there are no jobs and no filter THEN "No jobs yet" shows with a link to start an import (JOBS-06)', async () => {
		answerJobs(() => ({ items: [] }));

		renderPage();

		expect(await screen.findByText('No jobs yet')).toBeInTheDocument();
		expect(
			screen.getByText(
				'Start an import and its jobs show up here as they run.',
			),
		).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: 'Start an import' }),
		).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		expect(screen.queryByText('No jobs match these filters')).toBeNull();
		expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
	});

	it('WHEN the URL holds only unknown values and there are no jobs THEN "No jobs yet" shows, not the no-match state (JOBS-06, X-URL-01)', async () => {
		answerJobs(() => ({ items: [] }));

		renderPage('?status=bogus');

		expect(await screen.findByText('No jobs yet')).toBeInTheDocument();
		expect(screen.queryByText('No jobs match these filters')).toBeNull();
	});

	it('WHEN no job matches the filters THEN "No jobs match these filters" shows with Clear filters (JOBS-06)', async () => {
		answerJobs(() => ({ items: [] }));

		renderPage('?type=CHARGE');

		expect(
			await screen.findByText('No jobs match these filters'),
		).toBeInTheDocument();
		expect(
			screen.getByText('Try another status or type, or clear the filters.'),
		).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: 'Clear filters' }),
		).toBeInTheDocument();
		expect(screen.queryByText('No jobs yet')).toBeNull();
		expect(screen.queryByRole('link', { name: 'Start an import' })).toBeNull();
	});

	it('WHEN Clear filters is clicked THEN both filters leave the URL, the unfiltered list is asked and focus goes to the filter before it (JOBS-06, X-URL-01)', async () => {
		const searches = answerJobs((params) =>
			params.size === 0 ? { items: [job({ type: 'MOCK' })] } : { items: [] },
		);
		const { user, onUrlUpdate } = renderPage('?status=CANCELLED&type=CHARGE');
		await screen.findByText('No jobs match these filters');

		await user.click(screen.getByRole('button', { name: 'Clear filters' }));

		expect(await screen.findByText('Mock job')).toBeInTheDocument();
		expect(lastUrl(onUrlUpdate)).toBe('');
		expect(searches).toStrictEqual(['?status=CANCELLED&type=CHARGE', '']);
		expect(filter('Status')).toHaveTextContent('Any status');
		expect(filter('Type')).toHaveTextContent('Any type');
		expect(filter('Type')).toHaveFocus();
	});
});

describe('JobsPage: test job types', () => {
	it('WHEN test job types are on and the URL holds ?type=MOCK THEN it is sent and the Type filter reads Mock job', async () => {
		const searches = answerJobs();

		renderPage('?type=MOCK');

		await screen.findByRole('link', { name: /^Mock job ?,/ });
		expect(searches).toStrictEqual(['?type=MOCK']);
		expect(filter('Type')).toHaveTextContent('Mock job');
	});

	it('WHEN test job types are off and the Type filter opens THEN it offers Any type and the four product types, with no Mock job or Charge', async () => {
		flags.testJobTypes = false;
		answerJobs();
		const { user } = renderPage();
		await screen.findByText('Mock job');

		expect(await optionsOf(user, 'Type')).toStrictEqual([
			'Any type',
			'Import',
			'Images',
			'AI enrichment',
			'Summary',
		]);
	});

	it.each(['?type=MOCK', '?type=CHARGE'])(
		'WHEN test job types are off and the URL holds %s THEN nothing is sent for it and the Type filter reads Any type',
		async (search) => {
			flags.testJobTypes = false;
			const searches = answerJobs();

			renderPage(search);

			await screen.findByText('Mock job');
			expect(searches).toStrictEqual(['']);
			expect(filter('Type')).toHaveTextContent('Any type');
		},
	);

	it('WHEN test job types are off and the URL holds ?status=QUEUED&type=MOCK THEN only the status is sent', async () => {
		flags.testJobTypes = false;
		const searches = answerJobs();

		renderPage('?status=QUEUED&type=MOCK');

		await screen.findByText('Mock job');
		expect(searches).toStrictEqual(['?status=QUEUED']);
		expect(filter('Status')).toHaveTextContent('Waiting');
		expect(filter('Type')).toHaveTextContent('Any type');
	});

	it('WHEN test job types are off and the URL holds only ?type=MOCK with no jobs THEN "No jobs yet" shows, not the no-match state', async () => {
		flags.testJobTypes = false;
		answerJobs(() => ({ items: [] }));

		renderPage('?type=MOCK');

		expect(await screen.findByText('No jobs yet')).toBeInTheDocument();
	});

	it('WHEN test job types are off THEN existing mock jobs and charges still show by their type', async () => {
		flags.testJobTypes = false;
		answerJobs(() => ({
			items: [job({ type: 'MOCK' }), job({ type: 'CHARGE' })],
		}));

		renderPage();

		expect(
			await screen.findByRole('link', { name: /^Mock job ?,/ }),
		).toBeInTheDocument();
		expect(
			screen.getByRole('link', { name: /^Charge ?,/ }),
		).toBeInTheDocument();
	});
});
