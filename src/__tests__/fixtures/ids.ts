/**
 * A fresh random UUID, the shape of every Relay id. Fixtures never reuse an
 * id captured from the real API.
 */
export const fakeUuid = (): string => crypto.randomUUID();

/**
 * The account every fixture belongs to unless told otherwise, so jobs,
 * pipelines, products and the viewer line up. A made-up id.
 */
export const FIXTURE_USER_ID = '5e0c4a1b-2d3f-4e5a-8b6c-7d8e9f0a1b2c';

/** The fixture account's address: `example.com`, never a real one. */
export const FIXTURE_EMAIL = 'seller@example.com';

/** The fixtures' clock: a made-up run, in the API's ISO-8601 UTC format. */
export const FIXTURE_TIMES = {
	created: '2026-12-01T09:00:00.000Z',
	started: '2026-12-01T09:00:01.250Z',
	progressed: '2026-12-01T09:00:02.500Z',
	finished: '2026-12-01T09:00:04.750Z',
} as const;
