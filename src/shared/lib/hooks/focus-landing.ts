// Disabled controls count: one disabled now may be enabled by the time focus has to land.
const CONTROL = [
	'a[href]',
	'button',
	'input:not([type="hidden"])',
	'select',
	'textarea',
	'[tabindex]:not([tabindex="-1"])',
].join(',');

export type Landings = {
	controls: HTMLElement[];
	regions: HTMLElement[];
};

export function focusWasLost(): boolean {
	const active = document.activeElement;
	return active === null || active === document.body;
}

function regionsAround(node: HTMLElement): HTMLElement[] {
	const regions: HTMLElement[] = [];
	for (
		let region = node.parentElement;
		region !== null && region !== document.body;
		region = region.parentElement
	) {
		regions.push(region);
	}
	return regions;
}

// Region by region outward from the node; in each, the nearest first, those before it ahead of those after.
function controlsAround(
	node: HTMLElement,
	regions: HTMLElement[],
): HTMLElement[] {
	const controls: HTMLElement[] = [];
	let inner: HTMLElement = node;
	for (const region of [...regions, document.body]) {
		const before: HTMLElement[] = [];
		const after: HTMLElement[] = [];
		for (const control of region.querySelectorAll<HTMLElement>(CONTROL)) {
			if (inner.contains(control)) continue;
			if (
				node.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_PRECEDING
			) {
				before.push(control);
			} else {
				after.push(control);
			}
		}
		controls.push(...before.reverse(), ...after);
		inner = region;
	}
	return controls;
}

export function landingsAround(node: HTMLElement): Landings {
	const regions = regionsAround(node);
	return { controls: controlsAround(node, regions), regions };
}

export function tryFocus(element: HTMLElement, preventScroll = false): boolean {
	if (!element.isConnected) return false;
	element.focus({ preventScroll });
	return document.activeElement === element;
}

function focusRegion(regions: readonly HTMLElement[]): HTMLElement | null {
	const region = regions.find((element) => element.isConnected);
	if (region === undefined) return null;
	if (!region.hasAttribute('tabindex')) {
		region.tabIndex = -1;
		// Only for this landing: left on, any click on the region's text would focus it.
		region.addEventListener('blur', () => region.removeAttribute('tabindex'), {
			once: true,
		});
	}
	return tryFocus(region, true) ? region : null;
}

/**
 * Moves focus that fell to the page's body to the first of `controls` that takes it, or else to
 * the nearest of `regions` still on the page, then keeps watching where it landed.
 */
export function land({ controls, regions }: Landings): void {
	const landed =
		controls.find((control) => tryFocus(control)) ?? focusRegion(regions);
	if (landed) keepFocusOnPage(landed);
}

/**
 * Watches a focused element until the user moves on from it. If it leaves the page or turns
 * disabled while it still holds focus (a row a refetch removes, a Retry all whose list emptied),
 * focus lands next to where it was instead of on the body.
 */
export function keepFocusOnPage(element: HTMLElement): void {
	const landingsAtStart = landingsAround(element);
	const observer = new MutationObserver(() => {
		const isGone = !element.isConnected;
		if (!isGone && !element.matches(':disabled')) return;
		stop();
		// A browser takes focus off a control that turns disabled only at its next rendering step.
		if (focusWasLost() || document.activeElement === element) {
			land(isGone ? landingsAtStart : landingsAround(element));
		}
	});
	const onFocusOut = (event: FocusEvent): void => {
		// Focus that fell to the body, as from a control disabled while pending, is still its own.
		if (event.relatedTarget !== null) stop();
	};
	// Pressed, it is the user's: what its action removes is left to that control's own rescue.
	const onClick = (): void => stop();

	function stop(): void {
		observer.disconnect();
		element.removeEventListener('focusout', onFocusOut);
		element.removeEventListener('click', onClick);
	}

	observer.observe(document.body, {
		childList: true,
		subtree: true,
		attributeFilter: ['disabled'],
	});
	element.addEventListener('focusout', onFocusOut);
	element.addEventListener('click', onClick);
}
