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

// A countdown starts its interval in an effect, which can still be pending once its message shows.
export async function waitForCountdown(): Promise<void> {
	await vi.waitUntil(() => vi.getTimerCount() > 0);
}
