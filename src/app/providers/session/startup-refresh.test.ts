import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { getAccessToken } from '@/shared/api';
import { server, sessionUrl } from '@/shared/api/msw';
import { SESSION_ROUTES } from '@/shared/config';

import { signedInAnswer } from '@/__tests__/fixtures';

import {
	refreshOnStartup,
	resetStartupRefreshForTests,
	retryStartupRefresh,
} from './startup-refresh';

const REFRESH_URL = `${sessionUrl}${SESSION_ROUTES.REFRESH}`;

function answerSession() {
	const answer = signedInAnswer();
	let requests = 0;
	server.use(
		http.post(REFRESH_URL, () => {
			requests += 1;
			return HttpResponse.json(answer);
		}),
	);
	return { answer, requests: () => requests };
}

beforeEach(() => {
	resetStartupRefreshForTests();
});

afterEach(() => {
	resetStartupRefreshForTests();
});

describe('startup refresh', () => {
	it('WHEN it is asked for twice THEN one refresh request and the same answer', async () => {
		const { requests } = answerSession();

		const first = refreshOnStartup();
		const second = refreshOnStartup();

		expect(second).toBe(first);
		await first;
		await refreshOnStartup();
		expect(requests()).toBe(1);
	});

	it.each([
		['the start-up refresh', refreshOnStartup],
		['a retry', retryStartupRefresh],
	])(
		'WHEN %s answers a session THEN the token goes to the holder and what the tab keeps holds the user only',
		async (_, start) => {
			const { answer } = answerSession();

			await start();
			const kept = await refreshOnStartup();

			expect(getAccessToken()).toBe(answer.accessToken);
			expect(kept).toStrictEqual({ user: answer.user });
			expect(JSON.stringify(kept)).not.toContain(answer.accessToken);
		},
	);
});
