import type { UploadSlip } from '@/entities/upload';

import { HTTP_METHODS, HTTP_STATUS_CODES } from '@/shared/config';

export type UploadFailure =
	| { kind: 'expired' }
	| { kind: 'too-large' }
	| { kind: 'refused'; status: number; code: string | null }
	| { kind: 'network' }
	| { kind: 'aborted' };

export type UploadResult = { ok: true } | { ok: false; failure: UploadFailure };

export type UploadOptions = {
	onProgress?: (percent: number) => void;
	signal?: AbortSignal;
};

type UploadProgressEvent = Pick<
	ProgressEvent,
	'lengthComputable' | 'loaded' | 'total'
>;

const S3_ERROR_CODE = /<Code>([A-Za-z0-9]{1,64})<\/Code>/;

// A Map, so a code such as "constructor" can't find an Object prototype member.
const KNOWN_S3_CODES = new Map<string, UploadFailure>([
	['AccessDenied', { kind: 'expired' }],
	['EntityTooLarge', { kind: 'too-large' }],
]);

export function uploadToPresignedPost(
	slip: Pick<UploadSlip, 'url' | 'fields'>,
	file: Blob,
	{ onProgress, signal }: UploadOptions = {},
): Promise<UploadResult> {
	return new Promise((resolve) => {
		if (signal?.aborted) {
			resolve(failed({ kind: 'aborted' }));
			return;
		}

		const xhr = new XMLHttpRequest();
		let settled = false;

		const settle = (result: UploadResult) => {
			if (settled) return;
			settled = true;
			signal?.removeEventListener('abort', onAbort);
			resolve(result);
		};
		// Settled from the signal, not the XHR's abort event, so a late answer can't revive an aborted upload.
		const onAbort = () => {
			settle(failed({ kind: 'aborted' }));
			xhr.abort();
		};

		if (onProgress) {
			xhr.upload.addEventListener('progress', (event) => {
				const percent = toUploadPercent(event);
				if (!settled && percent !== null) onProgress(percent);
			});
		}
		xhr.addEventListener('load', () =>
			settle(readS3Answer(xhr.status, xhr.responseText)),
		);
		xhr.addEventListener('error', () => settle(failed({ kind: 'network' })));
		xhr.addEventListener('timeout', () => settle(failed({ kind: 'network' })));
		xhr.addEventListener('abort', () => settle(failed({ kind: 'aborted' })));
		signal?.addEventListener('abort', onAbort, { once: true });

		try {
			xhr.open(HTTP_METHODS.POST, slip.url);
			// No request headers: the browser writes the multipart boundary, and S3 refuses an Authorization header.
			xhr.send(buildForm(slip.fields, file));
		} catch {
			settle(failed({ kind: 'network' }));
		}
	});
}

export function toUploadPercent({
	lengthComputable,
	loaded,
	total,
}: UploadProgressEvent): number | null {
	if (!lengthComputable || total <= 0) return null;

	return Math.min(100, Math.max(0, Math.floor((loaded / total) * 100)));
}

function buildForm(fields: Record<string, string>, file: Blob): FormData {
	const form = new FormData();
	// S3 ignores every field after the file, so the slip's fields all go first.
	for (const [name, value] of Object.entries(fields)) form.append(name, value);
	form.append('file', file);
	return form;
}

// S3's body is untrusted text: only its error code is read, and only if it is a plain word.
function readS3Answer(status: number, body: string): UploadResult {
	if (status === HTTP_STATUS_CODES.NO_CONTENT) return { ok: true };
	if (status === 0) return failed({ kind: 'network' });

	const code = S3_ERROR_CODE.exec(body)?.[1] ?? null;
	const known = code === null ? undefined : KNOWN_S3_CODES.get(code);

	return failed(known ?? { kind: 'refused', status, code });
}

function failed(failure: UploadFailure): UploadResult {
	return { ok: false, failure };
}
