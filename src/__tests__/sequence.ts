export type Answer = () => Response | Promise<Response>;

// Each call takes the next item; the last one answers every call after it.
export function inSequence<T>(items: readonly T[]): () => T {
	let calls = 0;
	return () => items[Math.min(calls++, items.length - 1)];
}
