// Revoked a while after the click, not as it returns: some browsers read the URL later and would save nothing.
export const SAVED_OBJECT_URL_LIFETIME_MS = 40_000;

export function saveObjectUrl(url: string, fileName: string): void {
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	// In the document for the click: older Firefox ignores one on a detached link.
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), SAVED_OBJECT_URL_LIFETIME_MS);
}
