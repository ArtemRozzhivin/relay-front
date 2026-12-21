import { onTestFinished, vi } from 'vitest';

type SavedFile = { name: string; url: string };

const OBJECT_URL_METHODS = ['createObjectURL', 'revokeObjectURL'] as const;

export function readBlobText(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		// ignoreBOM: a file's byte order mark is part of what is checked.
		reader.onload = () =>
			resolve(
				new TextDecoder('utf-8', { ignoreBOM: true }).decode(
					reader.result as ArrayBuffer,
				),
			);
		reader.onerror = () => reject(reader.error);
		reader.readAsArrayBuffer(blob);
	});
}

// jsdom has no object URLs and follows no download link: the files the app saves are recorded instead.
export function stubDownloads() {
	const blobs = new Map<string, Blob>();
	const revoked: string[] = [];
	const saved: SavedFile[] = [];
	const descriptors = OBJECT_URL_METHODS.map(
		(method) => [method, Object.getOwnPropertyDescriptor(URL, method)] as const,
	);

	Object.assign(URL, {
		createObjectURL: (blob: Blob): string => {
			const url = `blob:${window.location.origin}/file-${blobs.size + 1}`;
			blobs.set(url, blob);
			return url;
		},
		revokeObjectURL: (url: string): void => {
			revoked.push(url);
		},
	});
	const click = vi
		.spyOn(HTMLAnchorElement.prototype, 'click')
		.mockImplementation(function (this: HTMLAnchorElement) {
			saved.push({ name: this.download, url: this.getAttribute('href') ?? '' });
		});

	onTestFinished(() => {
		click.mockRestore();
		for (const [method, descriptor] of descriptors) {
			if (descriptor) Object.defineProperty(URL, method, descriptor);
			else Reflect.deleteProperty(URL, method);
		}
	});

	return {
		saved,
		revoked,
		made: (): string[] => [...blobs.keys()],
		savedText: (file: SavedFile): Promise<string> => {
			const blob = blobs.get(file.url);
			if (blob === undefined) throw new Error(`No object URL ${file.url}`);
			return readBlobText(blob);
		},
	};
}
