export type ExpiryRefetchThrottle = {
	request: () => void;
	cancel: () => void;
};

export function createExpiryRefetchThrottle(
	refetch: () => Promise<void>,
	gapMs: number,
): ExpiryRefetchThrottle {
	let inFlight = false;
	let waiting = false;
	let lastStartedAt = Number.NEGATIVE_INFINITY;
	let trailing: ReturnType<typeof setTimeout> | undefined;

	function run(): void {
		inFlight = true;
		waiting = false;
		lastStartedAt = Date.now();
		const settled = (): void => {
			inFlight = false;
			if (waiting) scheduleTrailing();
		};
		void refetch().then(settled, settled);
	}

	function scheduleTrailing(): void {
		if (inFlight || trailing !== undefined) return;
		trailing = setTimeout(
			() => {
				trailing = undefined;
				if (waiting) run();
			},
			Math.max(0, lastStartedAt + gapMs - Date.now()),
		);
	}

	return {
		request: () => {
			const idle = !inFlight && trailing === undefined;
			if (idle && Date.now() - lastStartedAt >= gapMs) {
				run();
				return;
			}
			waiting = true;
			scheduleTrailing();
		},
		cancel: () => {
			clearTimeout(trailing);
			trailing = undefined;
			waiting = false;
		},
	};
}
