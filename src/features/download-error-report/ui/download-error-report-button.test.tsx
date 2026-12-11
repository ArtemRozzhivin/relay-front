import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';

import { api } from '@/shared/api';
import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { DownloadErrorReportButton } from './download-error-report-button';

const EXPIRES_AT = '2026-12-01T09:05:00.000Z';

const withBadRows = (): Job => job({ type: 'import.csv', status: 'SUCCEEDED' });

afterEach(() => {
	vi.restoreAllMocks();
});

function stubNavigation() {
	const assign = vi.fn();
	vi.stubGlobal('location', { ...window.location, assign });
	return assign;
}

function answerReport(subject: Job, answer: (served: number) => Response) {
	const reads: string[] = [];
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.ERROR_REPORT(subject.id)}`, () => {
			reads.push(subject.id);
			return answer(reads.length);
		}),
	);
	return reads;
}

describe('DownloadErrorReportButton: when it shows', () => {
	it('WHEN a succeeded import had invalid rows THEN the download is offered', () => {
		renderWithProviders(<DownloadErrorReportButton job={withBadRows()} />);

		expect(
			screen.getByRole('button', { name: 'Download error report' }),
		).toBeEnabled();
	});

	it.each<[string, Job]>([
		[
			'a succeeded import with no invalid rows',
			job({
				type: 'import.csv',
				status: 'SUCCEEDED',
				result: { rows: 10, imported: 10, invalid: 0, invalidSamples: [] },
			}),
		],
		[
			'an import dead-lettered as IMPORT_MOSTLY_INVALID',
			job({
				type: 'import.csv',
				status: 'DEAD_LETTERED',
				error: jobError('TERMINAL_FAILURE', {
					reason: 'IMPORT_MOSTLY_INVALID',
				}),
			}),
		],
		['a running import', job({ type: 'import.csv', status: 'RUNNING' })],
		['a succeeded AI batch', job({ type: 'ai.enrich', status: 'SUCCEEDED' })],
	])('WHEN the job is %s THEN nothing renders', (_name, subject) => {
		const { container } = renderWithProviders(
			<DownloadErrorReportButton job={subject} />,
		);

		expect(container).toBeEmptyDOMElement();
	});
});

describe('DownloadErrorReportButton: downloading', () => {
	it('WHEN it is clicked twice THEN each click asks the API for a fresh link and navigates to it', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const imported = withBadRows();
		const reads = answerReport(imported, (served) =>
			ok({
				url: `https://bucket.example.com/report-${served}.csv`,
				expiresAt: EXPIRES_AT,
			}),
		);
		renderWithProviders(<DownloadErrorReportButton job={imported} />);
		const button = screen.getByRole('button', {
			name: 'Download error report',
		});

		await user.click(button);
		await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
		await waitFor(() =>
			expect(button).toHaveAttribute('aria-disabled', 'false'),
		);
		await user.click(button);
		await waitFor(() => expect(assign).toHaveBeenCalledTimes(2));

		expect(reads).toHaveLength(2);
		expect(assign.mock.calls).toStrictEqual([
			['https://bucket.example.com/report-1.csv'],
			['https://bucket.example.com/report-2.csv'],
		]);
	});

	it('WHEN the link is being fetched THEN the button is busy and aria-disabled, and a double click asks once', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const imported = withBadRows();
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const reads: string[] = [];
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.ERROR_REPORT(imported.id)}`,
				async () => {
					reads.push(imported.id);
					await held;
					return ok({
						url: 'https://bucket.example.com/report.csv',
						expiresAt: EXPIRES_AT,
					});
				},
			),
		);
		renderWithProviders(<DownloadErrorReportButton job={imported} />);

		await user.dblClick(
			screen.getByRole('button', { name: 'Download error report' }),
		);

		const preparing = screen.getByRole('button', {
			name: 'Preparing download…',
		});
		expect(preparing).toHaveAttribute('aria-disabled', 'true');
		expect(preparing).toHaveAttribute('aria-busy', 'true');
		release();
		await waitFor(() =>
			expect(assign).toHaveBeenCalledExactlyOnceWith(
				'https://bucket.example.com/report.csv',
			),
		);
		expect(reads).toHaveLength(1);
	});

	it('WHEN it is pressed from the keyboard THEN focus stays on it while it reads Preparing download…, which its status region reads out', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const imported = withBadRows();
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.ERROR_REPORT(imported.id)}`,
				async () => {
					await held;
					return ok({
						url: 'https://bucket.example.com/report.csv',
						expiresAt: EXPIRES_AT,
					});
				},
			),
		);
		renderWithProviders(<DownloadErrorReportButton job={imported} />);
		const status = screen.getByRole('status');
		await user.tab();

		await user.keyboard('{Enter}');

		const preparing = screen.getByRole('button', {
			name: 'Preparing download…',
		});
		expect(preparing).toBeEnabled();
		expect(preparing).toHaveFocus();
		expect(status).toHaveTextContent('Preparing download…');
		release();
		await waitFor(() => expect(assign).toHaveBeenCalledOnce());
		await waitFor(() => expect(status).toBeEmptyDOMElement());
		expect(
			screen.getByRole('button', { name: 'Download error report' }),
		).toHaveFocus();
	});
});

describe('DownloadErrorReportButton: failures', () => {
	it('WHEN the session ends while the link is on its way THEN the aborted request toasts nothing and nothing navigates', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const error = vi.spyOn(toast, 'error');
		const imported = withBadRows();
		const reads: string[] = [];
		server.use(
			http.get(`${apiUrl}${API_ROUTES.JOBS.ERROR_REPORT(imported.id)}`, () => {
				reads.push(imported.id);
				return new Promise<Response>(() => {});
			}),
		);
		const { store } = renderWithProviders(
			<DownloadErrorReportButton job={imported} />,
		);

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);
		await waitFor(() => expect(reads).toHaveLength(1));
		act(() => {
			store.dispatch(api.util.resetApiState());
		});

		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Download error report' }),
			).toHaveAttribute('aria-busy', 'false'),
		);
		expect(error).not.toHaveBeenCalled();
		expect(assign).not.toHaveBeenCalled();
	});

	it('WHEN the report has expired THEN the expiry copy replaces the button in a status region that was there before it, with no toast and no navigation', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const error = vi.spyOn(toast, 'error');
		const imported = withBadRows();
		answerReport(imported, () =>
			fail(404, 'ERROR_REPORT_NOT_FOUND', 'Error report not found'),
		);
		renderWithProviders(<DownloadErrorReportButton job={imported} />);
		const status = screen.getByRole('status');
		expect(status).toBeEmptyDOMElement();

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);

		await waitFor(() =>
			expect(status).toHaveTextContent(
				"The error report has expired (they're kept 7 days).",
			),
		);
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(error).not.toHaveBeenCalled();
		expect(assign).not.toHaveBeenCalled();
	});

	it("WHEN Relay can't be reached THEN the network copy is shown and the button can be tried again", async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const error = vi.spyOn(toast, 'error');
		const imported = withBadRows();
		answerReport(imported, () => HttpResponse.error());
		renderWithProviders(<DownloadErrorReportButton job={imported} />);

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				"Can't reach Relay. Check your connection.",
			),
		);
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Download error report' }),
			).toHaveAttribute('aria-disabled', 'false'),
		);
		expect(assign).not.toHaveBeenCalled();
	});

	it("WHEN the local stack's S3 emulator signs a plain http link THEN it is followed, as the API is plain http on this machine too", async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const imported = withBadRows();
		const url =
			'http://localhost:9000/relay-e2e/error-reports/report.csv?X-Amz-Signature=abc';
		answerReport(imported, () => ok({ url, expiresAt: EXPIRES_AT }));
		renderWithProviders(<DownloadErrorReportButton job={imported} />);

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);

		await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith(url));
	});

	it('WHEN the API answers a link that is not a web address THEN nothing navigates, the generic error is shown and the button can be tried again', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const error = vi.spyOn(toast, 'error');
		const imported = withBadRows();
		answerReport(imported, () =>
			ok({ url: 'javascript:alert(document.domain)', expiresAt: EXPIRES_AT }),
		);
		renderWithProviders(<DownloadErrorReportButton job={imported} />);

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				'Something went wrong. Please try again.',
			),
		);
		expect(assign).not.toHaveBeenCalled();
		await waitFor(() =>
			expect(
				screen.getByRole('button', { name: 'Download error report' }),
			).toHaveAttribute('aria-disabled', 'false'),
		);
	});

	it("WHEN the job isn't the account's THEN the not-found copy is shown", async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const imported = withBadRows();
		answerReport(imported, () => fail(404, 'JOB_NOT_FOUND', 'Job not found'));
		renderWithProviders(<DownloadErrorReportButton job={imported} />);

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				"This job doesn't exist, or isn't yours.",
			),
		);
	});

	it('WHEN the download hits the rate limit THEN the wait copy is shown, and the button keeps focus but asks for nothing for the wait', async () => {
		const user = userEvent.setup();
		const error = vi.spyOn(toast, 'error');
		const imported = withBadRows();
		const reads = answerReport(imported, () =>
			fail(429, 'TOO_MANY_REQUESTS', 'ThrottlerException: Too Many Requests', {
				headers: { 'Retry-After': '20' },
			}),
		);
		renderWithProviders(<DownloadErrorReportButton job={imported} />);
		await user.tab();
		await user.keyboard('{Enter}');

		await waitFor(() =>
			expect(error).toHaveBeenCalledExactlyOnceWith(
				'Too many requests — try again in 20 s.',
			),
		);
		const button = screen.getByRole('button', {
			name: 'Download error report',
		});
		expect(button).toHaveAttribute('aria-disabled', 'true');
		expect(button).toBeEnabled();
		expect(button).toHaveFocus();
		await user.keyboard('{Enter}');
		await user.click(button);
		expect(reads).toHaveLength(1);
	});

	it('WHEN the button unmounts while the link is on its way THEN nothing navigates and nothing throws', async () => {
		const user = userEvent.setup();
		const assign = stubNavigation();
		const imported = withBadRows();
		let release: () => void = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.get(
				`${apiUrl}${API_ROUTES.JOBS.ERROR_REPORT(imported.id)}`,
				async () => {
					await held;
					return ok({
						url: 'https://bucket.test/report.csv',
						expiresAt: EXPIRES_AT,
					});
				},
			),
		);
		const { unmount } = renderWithProviders(
			<DownloadErrorReportButton job={imported} />,
		);

		await user.click(
			screen.getByRole('button', { name: 'Download error report' }),
		);
		unmount();
		// Long enough for RTK to drop the unused entry before the answer lands.
		await new Promise((resolve) => setTimeout(resolve, 20));
		release();
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(assign).not.toHaveBeenCalled();
	});
});
