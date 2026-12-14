import { expect, onTestFinished } from 'vitest';

// A live region is read out when its text changes in the page, not when it arrives with its text,
// and not while an aria-busy element around it holds its changes back.
export function watchLiveRegions(): {
	expectReadOut: (status: HTMLElement, text: string) => void;
} {
	const changed: Node[] = [];
	const note = (records: MutationRecord[]) =>
		changed.push(...records.map((record) => record.target));
	const observer = new MutationObserver(note);
	observer.observe(document.body, { childList: true, subtree: true });
	onTestFinished(() => observer.disconnect());

	return {
		expectReadOut(status, text) {
			note(observer.takeRecords());
			expect(status).toHaveAttribute('role', 'status');
			expect(status).toHaveTextContent(text);
			expect(changed).toContain(status);
			expect(status.closest('[aria-busy="true"]')).toBeNull();
		},
	};
}
