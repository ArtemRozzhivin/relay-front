export const fakeUuid = (): string => crypto.randomUUID();

export const FIXTURE_USER_ID = '5e0c4a1b-2d3f-4e5a-8b6c-7d8e9f0a1b2c';

export const FIXTURE_EMAIL = 'seller@example.com';

export const FIXTURE_TIMES = {
	created: '2026-12-01T09:00:00.000Z',
	started: '2026-12-01T09:00:01.250Z',
	progressed: '2026-12-01T09:00:02.500Z',
	finished: '2026-12-01T09:00:04.750Z',
} as const;
