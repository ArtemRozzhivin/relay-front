import { http, HttpResponse } from 'msw';
import { vi } from 'vitest';

import type { ApiKey } from '@/entities/api-key';
import type { Billing, Plan } from '@/entities/billing';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, HTTP_STATUS_CODES } from '@/shared/config';
import { toast } from '@/shared/ui';

import { billing, FREE_LIMITS, PRO_LIMITS } from './fixtures';
import { inSequence } from './sequence';

type ListAnswer = ApiKey[] | (() => Response | Promise<Response>);

// Each GET /api-keys takes the next answer, and the last one answers every request after it.
export function answerList(answers: ListAnswer[]): { calls: () => number } {
	let calls = 0;
	const next = inSequence(answers);
	server.use(
		http.get(`${apiUrl}${API_ROUTES.API_KEYS.LIST}`, () => {
			const answer = next();
			calls += 1;
			return typeof answer === 'function' ? answer() : ok(answer);
		}),
	);
	return { calls: () => calls };
}

type BillingAnswer = Billing | (() => Response | Promise<Response>);

// Each GET /billing takes the next answer, and the last one answers every request after it.
export function answerBilling(answers: BillingAnswer[]): {
	calls: () => number;
} {
	let calls = 0;
	const next = inSequence(answers);
	server.use(
		http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => {
			const answer = next();
			calls += 1;
			return typeof answer === 'function' ? answer() : ok(answer);
		}),
	);
	return { calls: () => calls };
}

export function keyBilling(
	plan: Plan,
	usedKeys: number,
	fixture: Partial<Billing> = {},
): Billing {
	const base = billing({
		plan,
		limits: plan === 'PRO' ? PRO_LIMITS : FREE_LIMITS,
		...fixture,
	});
	return { ...base, usage: { ...base.usage, apiKeys: usedKeys } };
}

// The answers after which a request may still have been applied: its outcome is unknown.
export const LOST_ANSWERS: [string, () => Response][] = [
	['no answer at all', () => HttpResponse.error()],
	[
		'a proxy 502 with an HTML body',
		() =>
			new HttpResponse('<html><body>Bad gateway</body></html>', {
				status: 502,
				headers: { 'Content-Type': 'text/html' },
			}),
	],
	[
		'500 INTERNAL_ERROR',
		() =>
			fail(
				HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR,
				'INTERNAL_ERROR',
				'Internal server error',
			),
	],
];

export const CONSOLE_METHODS = [
	'log',
	'info',
	'warn',
	'error',
	'debug',
] as const;

export const TOAST_METHODS = [
	'success',
	'error',
	'info',
	'warning',
	'message',
] as const;

// Everywhere a secret could leak to: check every call of the returned spies for it.
export function spyOnOutputs() {
	return [
		...CONSOLE_METHODS.map((method) => vi.spyOn(console, method)),
		...TOAST_METHODS.map((method) => vi.spyOn(toast, method)),
	];
}
