import {
	act,
	createEvent,
	fireEvent,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { applyJobEvent, type SubmittedJob } from '@/entities/job';

import { apiUrl, fail, ok, server, TEST_REQUEST_ID } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES, ROUTING_PATH } from '@/shared/config';
import { isUuid } from '@/shared/lib';

import { deferred, waitForCountdown } from '@/__tests__/async';
import { jobUpdatedEvent, submittedJob } from '@/__tests__/fixtures';
import { watchLiveRegions } from '@/__tests__/live-region';
import { type Answer, inSequence } from '@/__tests__/sequence';
import { renderWithProviders } from '@/__tests__/test-utils';

import { SubmitTestJob } from './submit-test-job';

type Sent = { key: string | null; body: unknown };

const DEFAULT_MOCK_BODY = {
	type: 'MOCK',
	payload: { durationMs: 5000, steps: 10, failureRate: 0 },
	maxAttempts: 5,
};

const REPLAYED = 'Relay already had this request; here is the same job.';
const MAY_HAVE_STARTED =
	"Relay may have received it anyway. Submit the same values again: if it did, you'll get that job back, not a second one.";
const DEDUPLICATED =
	"Charged exactly once: a retry found this payment already made, so Relay didn't charge it again.";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	sessionStorage.clear();
});

function answerSubmits(...answers: Answer[]): Sent[] {
	const sent: Sent[] = [];
	const next = inSequence(answers);
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, async ({ request }) => {
			sent.push({
				key: request.headers.get('Idempotency-Key'),
				body: await request.json(),
			});
			return next()();
		}),
	);
	return sent;
}

const accepted = (answer: SubmittedJob) => () =>
	ok(answer, { status: HTTP_STATUS_CODES.ACCEPTED });

function renderPlayground() {
	const user = userEvent.setup();
	return { user, ...renderWithProviders(<SubmitTestJob />) };
}

const mockCard = () => screen.getByRole('region', { name: 'Mock job' });
const chargeCard = () => screen.getByRole('region', { name: 'Charge' });
const submitMock = () =>
	within(mockCard()).getByRole('button', { name: 'Submit mock job' });
const submitCharge = () =>
	within(chargeCard()).getByRole('button', { name: 'Submit charge' });

// The card's status region repeats the result's text off screen; these find the text shown.
const SHOWN = { ignore: '[role="status"], script, style' };
const findShown = (card: HTMLElement, text: string) =>
	within(card).findByText(text, SHOWN);
const sharedStatus = () =>
	screen
		.getAllByRole('status')
		.filter((region) => !region.closest('section'))[0];

async function replaceValue(
	user: UserEvent,
	card: HTMLElement,
	label: string,
	value: string,
): Promise<void> {
	const input = within(card).getByLabelText(label);
	await user.clear(input);
	if (value !== '') await user.type(input, value);
}

describe('SubmitTestJob: the Idempotency-Key', () => {
	it("WHEN a mock job is submitted THEN the POST carries a key and the form's values, and the result links to the job", async () => {
		const answer = submittedJob({ type: 'MOCK' });
		const sent = answerSubmits(accepted(answer));
		const { user } = renderPlayground();

		await user.click(submitMock());

		expect(await findShown(mockCard(), 'Job submitted.')).toBeInTheDocument();
		expect(sent).toHaveLength(1);
		expect(isUuid(sent[0].key ?? '')).toBe(true);
		expect(sent[0].body).toStrictEqual(DEFAULT_MOCK_BODY);
		expect(
			within(mockCard()).getByRole('link', { name: 'Open the job (Mock job)' }),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(answer.id));
		expect(within(mockCard()).getByText('Waiting')).toBeInTheDocument();
	});

	it('WHEN the same values are submitted twice THEN each submit carries its own key', async () => {
		const sent = answerSubmits(
			accepted(submittedJob({ type: 'MOCK' })),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		await user.click(submitMock());
		await waitFor(() => expect(sent).toHaveLength(2));

		expect(isUuid(sent[0].key ?? '')).toBe(true);
		expect(isUuid(sent[1].key ?? '')).toBe(true);
		expect(sent[1].key).not.toBe(sent[0].key);
		expect(sent[1].body).toStrictEqual(sent[0].body);
	});

	it('WHEN a submit gets no answer THEN the same values again reuse its key, and the replayed answer says Relay already had it', async () => {
		const answer = submittedJob({ type: 'MOCK' });
		const sent = answerSubmits(
			() => HttpResponse.error(),
			accepted({ ...answer, replayed: true }),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			`Can't reach Relay. Check your connection. ${MAY_HAVE_STARTED}`,
		);

		await user.click(submitMock());

		expect(await findShown(mockCard(), REPLAYED)).toBeInTheDocument();
		expect(sent).toHaveLength(2);
		expect(sent[1].key).toBe(sent[0].key);
		expect(within(mockCard()).queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN a submit got no answer and the page is reloaded THEN the same values reuse its key and get that job back', async () => {
		const answer = submittedJob({ type: 'CHARGE' });
		const sent = answerSubmits(
			() => HttpResponse.error(),
			accepted({ ...answer, replayed: true }),
		);
		const before = renderPlayground();
		await replaceValue(before.user, chargeCard(), 'Reference', 'order-1');
		await before.user.click(submitCharge());
		await within(chargeCard()).findByRole('alert');
		before.unmount();

		const { user } = renderPlayground();
		await replaceValue(user, chargeCard(), 'Reference', 'order-1');
		await user.click(submitCharge());

		expect(await findShown(chargeCard(), REPLAYED)).toBeInTheDocument();
		expect(sent).toHaveLength(2);
		expect(sent[1]).toStrictEqual(sent[0]);
	});

	it('WHEN the reloaded page gets its answer THEN the key is let go, and the same values after another reload start a new job', async () => {
		const sent = answerSubmits(
			() => HttpResponse.error(),
			accepted(submittedJob({ type: 'MOCK' })),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const first = renderPlayground();
		await first.user.click(submitMock());
		await within(mockCard()).findByRole('alert');
		first.unmount();
		const second = renderPlayground();
		await second.user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		second.unmount();

		const { user } = renderPlayground();
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent[1].key).toBe(sent[0].key);
		expect(sent[2].key).not.toBe(sent[0].key);
		expect(sent[2].body).toStrictEqual(sent[0].body);
	});

	it('WHEN the tab cannot keep anything THEN a submit with no answer still reuses its key on this page', async () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('Quota exceeded', 'QuotaExceededError');
		});
		const sent = answerSubmits(
			() => HttpResponse.error(),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		await within(mockCard()).findByRole('alert');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent[1].key).toBe(sent[0].key);
	});

	it('WHEN the values change after a submit got no answer THEN the next submit gets a new key', async () => {
		const sent = answerSubmits(
			() => HttpResponse.error(),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		await within(mockCard()).findByRole('alert');
		await replaceValue(user, mockCard(), 'Duration (ms)', '1000');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent[1].key).not.toBe(sent[0].key);
		expect(sent[1].body).toStrictEqual({
			...DEFAULT_MOCK_BODY,
			payload: { ...DEFAULT_MOCK_BODY.payload, durationMs: 1000 },
		});
	});

	it('WHEN the same request is sent again THEN it carries the same key and body, and the replay is highlighted', async () => {
		const answer = submittedJob({ type: 'CHARGE' });
		const sent = answerSubmits(
			accepted(answer),
			accepted({ ...answer, replayed: true }),
		);
		const { user } = renderPlayground();

		await replaceValue(user, chargeCard(), 'Reference', 'order-1042');
		await user.click(submitCharge());
		await findShown(chargeCard(), 'Job submitted.');
		await user.click(
			within(chargeCard()).getByRole('button', {
				name: 'Send the same request again (Charge)',
			}),
		);

		expect(await findShown(chargeCard(), REPLAYED)).toBeInTheDocument();
		expect(sent).toHaveLength(2);
		expect(sent[0].body).toStrictEqual({
			type: 'CHARGE',
			payload: { amountCents: 1999, reference: 'order-1042', delayMs: 0 },
			maxAttempts: 5,
		});
		expect(sent[1]).toStrictEqual(sent[0]);
		expect(
			within(chargeCard()).getByRole('link', { name: 'Open the job (Charge)' }),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(answer.id));
	});

	it('WHEN the API says the key was reused THEN the copy shows and the next submit gets a new key', async () => {
		const sent = answerSubmits(
			() =>
				fail(
					HTTP_STATUS_CODES.UNPROCESSABLE_ENTITY,
					'IDEMPOTENCY_KEY_REUSED',
					'Idempotency key reused with a different request',
				),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			'Something went wrong. Please try again.',
		);
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent[1].key).not.toBe(sent[0].key);
	});

	it('WHEN the server fails (500) THEN the reference and the retry hint show, and the same values reuse the key', async () => {
		const sent = answerSubmits(
			() =>
				fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			`Something went wrong. Reference: ${TEST_REQUEST_ID} ${MAY_HAVE_STARTED}`,
		);
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent[1].key).toBe(sent[0].key);
	});
});

describe('SubmitTestJob: double submit', () => {
	function holdSubmits(): { sent: Sent[]; release: () => void } {
		let release: () => void = () => {};
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const sent = answerSubmits(async () => {
			await held;
			return ok(submittedJob({ type: 'MOCK' }), {
				status: HTTP_STATUS_CODES.ACCEPTED,
			});
		});
		return { sent, release };
	}

	it('WHEN the submit button is double-clicked before the answer THEN one POST is sent, and the busy button refuses a further press or Enter', async () => {
		const { sent, release } = holdSubmits();
		const { user } = renderPlayground();

		await user.dblClick(submitMock());

		const busy = within(mockCard()).getByRole('button', {
			name: 'Submitting…',
		});
		expect(busy).toHaveAttribute('aria-disabled', 'true');
		expect(busy).toHaveAttribute('aria-busy', 'true');
		await user.click(busy);
		await user.keyboard('{Enter}');
		fireEvent.submit(busy);
		release();
		await findShown(mockCard(), 'Job submitted.');
		expect(sent).toHaveLength(1);
	});

	it('WHEN the same request is being sent again THEN Send again reads Sending…, keeps focus, is read out, and a press or Enter sends nothing more', async () => {
		const answer = submittedJob({ type: 'MOCK' });
		const held = deferred();
		const sent = answerSubmits(accepted(answer), async () => {
			await held.promise;
			return ok(
				{ ...answer, replayed: true },
				{
					status: HTTP_STATUS_CODES.ACCEPTED,
				},
			);
		});
		const { user } = renderPlayground();
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		const sendAgain = within(mockCard()).getByRole('button', {
			name: 'Send the same request again (Mock job)',
		});

		await user.click(sendAgain);

		expect(sendAgain).toHaveAccessibleName('Sending… (Mock job)');
		expect(sendAgain).toHaveAttribute('aria-disabled', 'true');
		expect(sendAgain).toBeEnabled();
		expect(sendAgain).toHaveFocus();
		expect(
			within(mockCard())
				.getAllByRole('status')
				.map((region) => region.textContent),
		).toContain('Sending…');
		await user.click(sendAgain);
		await user.keyboard('{Enter}');
		held.resolve();
		expect(await findShown(mockCard(), REPLAYED)).toBeInTheDocument();
		expect(sendAgain).toHaveFocus();
		expect(sent).toHaveLength(2);
	});

	it("WHEN a double click's second click lands after a fast answer THEN it starts nothing", async () => {
		const sent = answerSubmits(
			accepted(submittedJob({ type: 'MOCK' })),
			accepted(submittedJob({ type: 'MOCK' })),
		);
		const { user } = renderPlayground();

		await user.dblClick(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent).toHaveLength(1);
	});

	it.each([
		['mock job', mockCard, 'Submit mock job'],
		['charge', chargeCard, 'Submit charge'],
	])(
		'WHEN a %s submit pressed from the keyboard is under way and then fails THEN the button is never disabled, so focus stays on it',
		async (_label, card, name) => {
			answerSubmits(async () => {
				await delay(30);
				return fail(
					HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
					'INTERNAL_ERROR',
					'Internal server error',
				);
			});
			const { user } = renderPlayground();
			await replaceValue(user, chargeCard(), 'Reference', 'order-1042');

			within(card()).getByLabelText('Max attempts').focus();
			await user.tab();
			const button = within(card()).getByRole('button', { name });
			expect(button).toHaveFocus();
			await user.keyboard('{Enter}');

			const pending = await within(card()).findByRole('button', {
				name: 'Submitting…',
			});
			expect(pending).toBeEnabled();
			expect(pending).toHaveFocus();
			await within(card()).findByRole('alert');
			expect(button).toBeEnabled();
			expect(button).toHaveFocus();
		},
	);

	it.each([
		['in a field', () => within(mockCard()).getByLabelText('Duration (ms)')],
		['on the submit button', submitMock],
	])(
		'WHEN Enter is held %s THEN the first press submits and its repeats are cancelled before they can',
		async (_where, target) => {
			const sent = answerSubmits(
				accepted(submittedJob({ type: 'MOCK' })),
				accepted(submittedJob({ type: 'MOCK' })),
			);
			const { user } = renderPlayground();
			target().focus();

			await user.keyboard('{Enter}');
			await findShown(mockCard(), 'Job submitted.');
			const repeat = createEvent.keyDown(target(), {
				key: 'Enter',
				code: 'Enter',
				repeat: true,
			});
			fireEvent(target(), repeat);

			expect(repeat.defaultPrevented).toBe(true);
			expect(sent).toHaveLength(1);
		},
	);

	it('WHEN the form is submitted again in the same tick THEN one POST is sent', async () => {
		const { sent, release } = holdSubmits();
		renderPlayground();
		const form = submitMock().closest('form') as HTMLFormElement;

		fireEvent.submit(form);
		fireEvent.submit(form);
		await waitFor(() => expect(sent).toHaveLength(1));
		release();
		await findShown(mockCard(), 'Job submitted.');

		expect(sent).toHaveLength(1);
	});
});

describe('SubmitTestJob: the ranges', () => {
	it('WHEN mock values are out of range THEN each field says so and nothing is sent', async () => {
		const sent = answerSubmits(accepted(submittedJob({ type: 'MOCK' })));
		const { user } = renderPlayground();
		const card = mockCard();

		await replaceValue(user, card, 'Duration (ms)', '60001');
		await replaceValue(user, card, 'Steps', '0');
		await replaceValue(user, card, 'Failure rate', '1.5');
		await replaceValue(user, card, 'Max attempts', '2.5');
		await user.click(submitMock());

		expect(
			await within(card).findByText(
				'Enter a whole number of milliseconds from 0 to 60,000.',
			),
		).toBeInTheDocument();
		expect(
			within(card).getByText('Enter a whole number of steps from 1 to 100.'),
		).toBeInTheDocument();
		expect(
			within(card).getByText('Enter a number from 0 to 1, such as 0.3.'),
		).toBeInTheDocument();
		expect(
			within(card).getByText('Enter a whole number of attempts from 1 to 20.'),
		).toBeInTheDocument();
		expect(within(card).getByLabelText('Duration (ms)')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
		expect(sent).toHaveLength(0);
	});

	it('WHEN charge values are out of range THEN each field says so and nothing is sent', async () => {
		const sent = answerSubmits(accepted(submittedJob({ type: 'CHARGE' })));
		const { user } = renderPlayground();
		const card = chargeCard();

		await replaceValue(user, card, 'Amount (cents)', '0');
		await replaceValue(user, card, 'Delay (ms)', '-1');
		await replaceValue(user, card, 'Max attempts', '21');
		await user.click(submitCharge());

		expect(
			await within(card).findByText('Enter a whole number of cents above 0.'),
		).toBeInTheDocument();
		expect(within(card).getByText('Enter a reference.')).toBeInTheDocument();
		expect(
			within(card).getByText(
				'Enter a whole number of milliseconds from 0 to 60,000.',
			),
		).toBeInTheDocument();
		expect(
			within(card).getByText('Enter a whole number of attempts from 1 to 20.'),
		).toBeInTheDocument();
		expect(sent).toHaveLength(0);
	});

	it('WHEN the reference is longer than 200 characters THEN it says so and nothing is sent', async () => {
		const sent = answerSubmits(accepted(submittedJob({ type: 'CHARGE' })));
		const { user } = renderPlayground();
		const reference = within(chargeCard()).getByLabelText('Reference');

		await user.click(reference);
		await user.paste('r'.repeat(201));
		await user.click(submitCharge());

		expect(
			await within(chargeCard()).findByText('Use 200 characters or fewer.'),
		).toBeInTheDocument();
		expect(sent).toHaveLength(0);
	});

	it('WHEN the values sit on the edges of the ranges THEN they are sent as numbers, the reference trimmed', async () => {
		const sent = answerSubmits(
			accepted(submittedJob({ type: 'MOCK' })),
			accepted(submittedJob({ type: 'CHARGE' })),
		);
		const { user } = renderPlayground();

		await replaceValue(user, mockCard(), 'Duration (ms)', '60000');
		await replaceValue(user, mockCard(), 'Steps', '100');
		await replaceValue(user, mockCard(), 'Failure rate', '1');
		await replaceValue(user, mockCard(), 'Max attempts', '20');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		await replaceValue(user, chargeCard(), 'Amount (cents)', '1');
		await replaceValue(user, chargeCard(), 'Reference', '  order-7  ');
		await replaceValue(user, chargeCard(), 'Delay (ms)', '60000');
		await replaceValue(user, chargeCard(), 'Max attempts', '1');
		await user.click(submitCharge());
		await findShown(chargeCard(), 'Job submitted.');

		expect(sent.map(({ body }) => body)).toStrictEqual([
			{
				type: 'MOCK',
				payload: { durationMs: 60000, steps: 100, failureRate: 1 },
				maxAttempts: 20,
			},
			{
				type: 'CHARGE',
				payload: { amountCents: 1, reference: 'order-7', delayMs: 60000 },
				maxAttempts: 1,
			},
		]);
	});

	it('WHEN the failure rate is typed with a decimal comma THEN it is sent as that decimal', async () => {
		const sent = answerSubmits(accepted(submittedJob({ type: 'MOCK' })));
		const { user } = renderPlayground();

		await replaceValue(user, mockCard(), 'Failure rate', '0,3');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		expect(sent[0].body).toStrictEqual({
			...DEFAULT_MOCK_BODY,
			payload: { ...DEFAULT_MOCK_BODY.payload, failureRate: 0.3 },
		});
	});

	it("WHEN the API refuses the values (400) THEN each detail sits under its field, one it can't place above the button, and focus lands on the first field once it is marked invalid", async () => {
		answerSubmits(() =>
			fail(
				HTTP_STATUS_CODES.BAD_REQUEST,
				'VALIDATION_FAILED',
				'Request validation failed',
				{
					details: [
						'payload.durationMs: Too big: expected number to be <=30000',
						'maxAttempts: Too big: expected number to be <=10',
						'Unrecognized key: "extra"',
					],
				},
			),
		);
		const { user } = renderPlayground();
		const duration = within(mockCard()).getByLabelText('Duration (ms)');
		const invalidOnFocus: (string | null)[] = [];
		duration.addEventListener('focusin', () =>
			invalidOnFocus.push(duration.getAttribute('aria-invalid')),
		);

		await user.click(submitMock());

		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			'Unrecognized key: "extra"',
		);
		await waitFor(() => expect(duration).toHaveFocus());
		expect(invalidOnFocus).toStrictEqual(['true']);
		expect(
			within(mockCard()).getByText('Too big: expected number to be <=30000'),
		).toBeInTheDocument();
		expect(
			within(mockCard()).getByText('Too big: expected number to be <=10'),
		).toBeInTheDocument();
		expect(within(mockCard()).getByLabelText('Duration (ms)')).toHaveAttribute(
			'aria-invalid',
			'true',
		);
	});
});

describe('SubmitTestJob: the rate limit', () => {
	it('WHEN the API answers 429 with Retry-After THEN the wait shows and both submit buttons refuse presses until it ends', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		const sent = answerSubmits(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too many requests; retry after the seconds in Retry-After',
				{ headers: { 'Retry-After': '30' } },
			),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());

		expect(await within(mockCard()).findByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 30 s.',
		);
		expect(within(chargeCard()).getByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 30 s.',
		);
		expect(submitMock()).toHaveAttribute('aria-disabled', 'true');
		expect(submitCharge()).toHaveAttribute('aria-disabled', 'true');
		expect(within(mockCard()).queryByRole('alert')).not.toBeInTheDocument();
		await user.click(submitMock());
		await user.keyboard('{Enter}');
		await replaceValue(user, chargeCard(), 'Reference', 'order-1042');
		await user.click(submitCharge());
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(29_000));
		expect(within(mockCard()).getByRole('timer')).toHaveTextContent(
			'Too many requests — try again in 1 s.',
		);
		expect(submitMock()).toHaveAttribute('aria-disabled', 'true');

		act(() => vi.advanceTimersByTime(1000));
		expect(submitMock()).toHaveAttribute('aria-disabled', 'false');
		expect(submitCharge()).toHaveAttribute('aria-disabled', 'false');
		expect(screen.queryByRole('timer')).not.toBeInTheDocument();
		expect(sent).toHaveLength(1);
	});

	it.each([
		['Submit mock job', 0, () => submitMock()],
		[
			'Send the same request again',
			1,
			() =>
				within(mockCard()).getByRole('button', {
					name: 'Send the same request again (Mock job)',
				}),
		],
	])(
		'WHEN "%s" is pressed from the keyboard and a 429 wait follows THEN it keeps focus through the wait, and no button is ever disabled',
		async (_name, earlierSubmits, pressed) => {
			vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
			const tooMany = () =>
				fail(
					HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
					'TOO_MANY_REQUESTS',
					'Too many requests; retry after the seconds in Retry-After',
					{ headers: { 'Retry-After': '5' } },
				);
			answerSubmits(
				...Array.from({ length: earlierSubmits }, () =>
					accepted(submittedJob({ type: 'MOCK' })),
				),
				tooMany,
			);
			const { user } = renderPlayground();
			if (earlierSubmits > 0) {
				await user.click(submitMock());
				await findShown(mockCard(), 'Job submitted.');
			}
			const button = pressed();
			button.focus();

			await user.keyboard('{Enter}');
			await within(mockCard()).findByRole('timer');

			const buttons = () => [
				submitMock(),
				submitCharge(),
				...within(mockCard()).queryAllByRole('button', {
					name: /^Send the same request again/,
				}),
			];
			expect(button).toHaveFocus();
			expect(button).toHaveAttribute('aria-disabled', 'true');
			for (const each of buttons()) expect(each).toBeEnabled();
			await waitForCountdown();
			act(() => vi.advanceTimersByTime(4000));
			expect(button).toHaveFocus();
			act(() => vi.advanceTimersByTime(1000));
			expect(button).toHaveFocus();
			expect(button).toHaveAttribute('aria-disabled', 'false');
			for (const each of buttons()) expect(each).toBeEnabled();
		},
	);

	it('WHEN the shared 429 wait ends THEN "You can try again now." is read out once, from a region there from the start', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		answerSubmits(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too many requests; retry after the seconds in Retry-After',
				{ headers: { 'Retry-After': '2' } },
			),
		);
		const { user } = renderPlayground();
		const status = sharedStatus();
		expect(status).toBeEmptyDOMElement();

		await user.click(submitMock());
		await within(mockCard()).findByRole('timer');
		expect(status).toBeEmptyDOMElement();
		await waitForCountdown();

		act(() => vi.advanceTimersByTime(2000));
		expect(sharedStatus()).toBe(status);
		expect(status).toHaveTextContent('You can try again now.');
	});

	it('WHEN a 429 comes without Retry-After THEN the short-wait copy shows and the button stays usable', async () => {
		answerSubmits(() =>
			fail(
				HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
				'TOO_MANY_REQUESTS',
				'Too many requests',
			),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());

		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			'Too many requests — try again shortly.',
		);
		expect(submitMock()).toHaveAttribute('aria-disabled', 'false');
	});
});

describe('SubmitTestJob: the result', () => {
	it('WHEN a submit is answered THEN its message is read out from a status region the card had from the start, apart from the text shown', async () => {
		answerSubmits(accepted(submittedJob({ type: 'MOCK' })));
		const { user } = renderPlayground();
		const status = within(mockCard()).getByRole('status');
		expect(status).toBeEmptyDOMElement();
		const regions = watchLiveRegions();

		await user.click(submitMock());
		const shown = await findShown(mockCard(), 'Job submitted.');

		regions.expectReadOut(status, 'Job submitted.');
		expect(status).not.toContainElement(shown);
	});

	it('WHEN the same request is sent again twice THEN the region empties while it is out, and the same replay is read out again', async () => {
		const answer = submittedJob({ type: 'MOCK' });
		const replayed = { ...answer, replayed: true };
		const held = deferred();
		answerSubmits(accepted(answer), accepted(replayed), async () => {
			await held.promise;
			return ok(replayed, { status: HTTP_STATUS_CODES.ACCEPTED });
		});
		const { user } = renderPlayground();
		const status = within(mockCard()).getByRole('status');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		const sendAgain = within(mockCard()).getByRole('button', {
			name: 'Send the same request again (Mock job)',
		});
		await user.click(sendAgain);
		await waitFor(() => expect(status).toHaveTextContent(REPLAYED));
		const regions = watchLiveRegions();

		await user.click(sendAgain);
		expect(status).toBeEmptyDOMElement();
		held.resolve();

		await waitFor(() => expect(status).toHaveTextContent(REPLAYED));
		regions.expectReadOut(status, REPLAYED);
	});

	it('WHEN a new submit is under way THEN the previous result stays, dimmed and busy, until the new job replaces it', async () => {
		const first = submittedJob({ type: 'MOCK' });
		const second = submittedJob({ type: 'MOCK' });
		const held = deferred();
		answerSubmits(accepted(first), async () => {
			await held.promise;
			return ok(second, { status: HTTP_STATUS_CODES.ACCEPTED });
		});
		const { user } = renderPlayground();
		const status = within(mockCard()).getByRole('status');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		const regions = watchLiveRegions();

		await user.click(submitMock());

		const link = within(mockCard()).getByRole('link', {
			name: 'Open the job (Mock job)',
		});
		expect(link).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(first.id));
		expect(link.closest('[aria-busy="true"]')).not.toBeNull();
		expect(status).toBeEmptyDOMElement();
		held.resolve();
		await waitFor(() =>
			expect(link).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(second.id)),
		);
		expect(link.closest('[aria-busy="true"]')).toBeNull();
		regions.expectReadOut(status, 'Job submitted.');
	});

	it('WHEN a new submit fails THEN the previous result goes and nothing is read out but the error', async () => {
		answerSubmits(accepted(submittedJob({ type: 'MOCK' })), () =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
			),
		);
		const { user } = renderPlayground();
		const status = within(mockCard()).getByRole('status');
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		await user.click(submitMock());

		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			MAY_HAVE_STARTED,
		);
		expect(
			within(mockCard()).queryByRole('link', {
				name: 'Open the job (Mock job)',
			}),
		).not.toBeInTheDocument();
		expect(status).toBeEmptyDOMElement();
	});

	it('WHEN a resend fails THEN its job stays, with the plain error and no "may have received it" line', async () => {
		const answer = submittedJob({ type: 'MOCK' });
		answerSubmits(accepted(answer), () => HttpResponse.error());
		const { user } = renderPlayground();
		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');

		await user.click(
			within(mockCard()).getByRole('button', {
				name: 'Send the same request again (Mock job)',
			}),
		);

		expect(await within(mockCard()).findByRole('alert')).toHaveTextContent(
			/^Can't reach Relay\. Check your connection\.$/,
		);
		expect(
			within(mockCard()).getByRole('link', { name: 'Open the job (Mock job)' }),
		).toHaveAttribute('href', ROUTING_PATH.JOB_DETAILS(answer.id));
	});

	it('WHEN a mock job is answered before any progress THEN a row is held for its progress, and a charge holds none', async () => {
		answerSubmits(
			accepted(submittedJob({ type: 'MOCK' })),
			accepted(submittedJob({ type: 'CHARGE' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		await replaceValue(user, chargeCard(), 'Reference', 'order-1');
		await user.click(submitCharge());
		await findShown(chargeCard(), 'Job submitted.');

		expect(mockCard().querySelector('.min-h-6\\.5')).toBeEmptyDOMElement();
		expect(chargeCard().querySelector('.min-h-6\\.5')).toBeNull();
	});

	it('WHEN a submitted charge succeeds with deduplicated THEN the exactly-once proof is highlighted', async () => {
		const answer = submittedJob({ type: 'CHARGE' });
		answerSubmits(accepted(answer));
		const { user, store } = renderPlayground();

		const status = within(chargeCard()).getByRole('status');
		await replaceValue(user, chargeCard(), 'Reference', 'order-1001');
		await user.click(submitCharge());
		await findShown(chargeCard(), 'Job submitted.');
		expect(within(chargeCard()).queryByText(DEDUPLICATED, SHOWN)).toBeNull();
		const regions = watchLiveRegions();

		act(() => {
			store.dispatch(
				applyJobEvent(
					jobUpdatedEvent(answer, {
						status: 'SUCCEEDED',
						attempts: 2,
						result: {
							charged: 1999,
							reference: 'order-1001',
							deduplicated: true,
						},
						updatedAt: '2026-12-08T10:00:05.000Z',
					}),
				),
			);
		});

		expect(await findShown(chargeCard(), DEDUPLICATED)).toBeInTheDocument();
		expect(within(chargeCard()).getByText('Done')).toBeInTheDocument();
		regions.expectReadOut(status, `Job submitted. ${DEDUPLICATED}`);
	});

	it('WHEN a charge succeeds without deduplicated THEN no exactly-once note shows', async () => {
		answerSubmits(
			accepted(
				submittedJob({ type: 'CHARGE', status: 'SUCCEEDED', replayed: true }),
			),
		);
		const { user } = renderPlayground();

		await replaceValue(user, chargeCard(), 'Reference', 'order-1001');
		await user.click(submitCharge());

		expect(await findShown(chargeCard(), REPLAYED)).toBeInTheDocument();
		expect(within(chargeCard()).getByText('Done')).toBeInTheDocument();
		expect(within(chargeCard()).queryByText(DEDUPLICATED, SHOWN)).toBeNull();
	});
});

describe('SubmitTestJob: names and landmarks', () => {
	it('WHEN both cards show a result THEN their links and resend buttons are told apart by job type', async () => {
		answerSubmits(
			accepted(submittedJob({ type: 'MOCK' })),
			accepted(submittedJob({ type: 'CHARGE' })),
		);
		const { user } = renderPlayground();

		await user.click(submitMock());
		await findShown(mockCard(), 'Job submitted.');
		await replaceValue(user, chargeCard(), 'Reference', 'order-1');
		await user.click(submitCharge());
		await findShown(chargeCard(), 'Job submitted.');

		expect(
			screen
				.getAllByRole('link', { name: /^Open the job/ })
				.map((link) => link.textContent),
		).toStrictEqual(['Open the job (Mock job)', 'Open the job (Charge)']);
		expect(
			screen
				.getAllByRole('button', { name: /^Send the same request again/ })
				.map((button) => button.textContent),
		).toStrictEqual([
			'Send the same request again (Mock job)',
			'Send the same request again (Charge)',
		]);
	});

	it('WHEN the charge form shows THEN Reference is marked required on screen and to screen readers, with no sample value in it', () => {
		renderPlayground();
		const reference = within(chargeCard()).getByLabelText('Reference');

		expect(reference).toHaveAttribute('aria-required', 'true');
		expect(reference).not.toHaveAttribute('placeholder');
		expect(within(chargeCard()).getByText('(required)')).toHaveAttribute(
			'aria-hidden',
			'true',
		);
		expect(
			within(chargeCard()).getByLabelText('Amount (cents)'),
		).toHaveAttribute('aria-required', 'false');
	});

	it('WHEN the cards show THEN each is one landmark named by its title, not a region and a form', () => {
		renderPlayground();

		expect(screen.getAllByRole('region', { name: 'Mock job' })).toHaveLength(1);
		expect(screen.getAllByRole('region', { name: 'Charge' })).toHaveLength(1);
		expect(screen.queryByRole('form', { name: 'Mock job' })).toBeNull();
		expect(screen.queryByRole('form', { name: 'Charge' })).toBeNull();
	});
});
