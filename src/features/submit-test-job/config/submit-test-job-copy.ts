export const MOCK_JOB_COPY = {
	title: 'Mock job',
	description:
		'Sleeps for a while and can fail on purpose: watch it retry and report progress, or cancel it.',
	submit: 'Submit mock job',
	durationMs: {
		label: 'Duration (ms)',
		hint: 'How long it sleeps in all: 0 to 60,000 ms.',
		invalid: 'Enter a whole number of milliseconds from 0 to 60,000.',
	},
	steps: {
		label: 'Steps',
		hint: 'The sleep is split into this many steps, each one reported as progress: 1 to 100.',
		invalid: 'Enter a whole number of steps from 1 to 100.',
	},
	failureRate: {
		label: 'Failure rate',
		hint: 'The chance each attempt fails on purpose, from 0 (never) to 1 (always).',
		invalid: 'Enter a number from 0 to 1, such as 0.3.',
	},
} as const;

export const CHARGE_JOB_COPY = {
	title: 'Charge',
	description:
		'A fake payment that Relay records exactly once, even if a worker dies halfway. No money moves.',
	submit: 'Submit charge',
	amountCents: {
		label: 'Amount (cents)',
		hint: 'A whole number of cents above 0, such as 1999.',
		invalid: 'Enter a whole number of cents above 0.',
	},
	reference: {
		label: 'Reference',
		hint: 'Your own label for the payment, such as an order number: up to 200 characters.',
		placeholder: 'order-1042',
		required: 'Enter a reference.',
		tooLong: 'Use 200 characters or fewer.',
	},
	delayMs: {
		label: 'Delay (ms)',
		hint: 'How long it keeps running after the payment is recorded: 0 to 60,000 ms.',
		invalid: 'Enter a whole number of milliseconds from 0 to 60,000.',
	},
} as const;

export const MAX_ATTEMPTS_COPY = {
	label: 'Max attempts',
	hint: 'How many times Relay tries before the job counts as failed: 1 to 20.',
	invalid: 'Enter a whole number of attempts from 1 to 20.',
} as const;

export const SUBMIT_TEST_JOB_COPY = {
	submitting: 'Submitting…',
	submitted: 'Job submitted.',
	replayed: 'Relay already had this request; here is the same job.',
	deduplicated:
		"Charged exactly once: a retry found this payment already made, so Relay didn't charge it again.",
	openJob: 'Open the job',
	openJobHint: 'Its page shows every attempt, and lets you cancel it.',
	sendAgain: 'Send the same request again',
	sendingAgain: 'Sending…',
	sendAgainHint:
		'It carries the same Idempotency-Key, so Relay answers with this job instead of starting another.',
	mayHaveStarted:
		"Relay may have received it anyway. Submit the same values again: if it did, you'll get that job back, not a second one.",
} as const;
