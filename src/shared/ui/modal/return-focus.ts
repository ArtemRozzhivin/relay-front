const TABBABLE = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled]):not([type="hidden"])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])',
].join(',');

export type FocusOrigin = {
	opener: HTMLElement;
	ancestors: HTMLElement[];
};

export function captureFocusOrigin(): FocusOrigin | null {
	const opener = document.activeElement;
	if (!(opener instanceof HTMLElement) || opener === document.body) return null;

	const ancestors: HTMLElement[] = [];
	for (
		let node = opener.parentElement;
		node && node !== document.body;
		node = node.parentElement
	) {
		ancestors.push(node);
	}
	return { opener, ancestors };
}

export function returnFocus({ opener, ancestors }: FocusOrigin): void {
	if (opener.isConnected) {
		opener.focus();
		return;
	}
	// The opener went with its action (a revoked key's button): land in what is left of its context.
	for (const ancestor of ancestors) {
		if (!ancestor.isConnected) continue;
		const target = ancestor.querySelector<HTMLElement>(TABBABLE);
		if (target) {
			target.focus();
			return;
		}
	}
}
