import { vi } from 'vitest';

export type Deferred<T = void> = {
	promise: Promise<T>;
	resolve: (value: T) => void;
};

export function deferred<T = void>(): Deferred<T> {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

// Long enough for MSW to answer and for what the answer sets off; wrap it in act when React renders.
export const settle = (): Promise<void> =>
	new Promise((done) => setTimeout(done, 50));

// useRetryAfterCountdown's tick: jsdom's animation frames and relative times tick on the fake setInterval too.
const COUNTDOWN_TICK_MS = 250;

type FakeTimer = { interval?: number };

// @sinonjs/fake-timers, behind vi.useFakeTimers, hangs its clock on each method it fakes.
function fakeTimers(): FakeTimer[] {
	const faked = setInterval as unknown as {
		clock?: { timers?: Record<string, FakeTimer> };
	};
	return Object.values(faked.clock?.timers ?? {});
}

// A countdown starts its interval in an effect, which can still be pending once its message shows.
export async function waitForCountdown(): Promise<void> {
	await vi.waitUntil(() =>
		fakeTimers().some(({ interval }) => interval === COUNTDOWN_TICK_MS),
	);
}
