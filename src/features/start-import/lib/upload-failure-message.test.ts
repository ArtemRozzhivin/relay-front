import { describe, expect, it } from 'vitest';

import type { UploadFailure } from '../api/upload-to-presigned-post';
import { uploadFailureMessage } from './upload-failure-message';

describe('uploadFailureMessage', () => {
	it.each<[UploadFailure, string]>([
		[
			{ kind: 'expired' },
			"The upload link expired before the upload started. Try again: it uses another of today's 20 uploads.",
		],
		[
			{ kind: 'too-large' },
			'This file is larger than 50 MB, the most Relay accepts.',
		],
		[
			{ kind: 'refused', status: 403, code: 'SignatureDoesNotMatch' },
			"The file storage refused the upload (SignatureDoesNotMatch). Try again: it uses another of today's 20 uploads.",
		],
		[
			{ kind: 'refused', status: 400, code: null },
			"The file storage refused the upload (status 400). Try again: it uses another of today's 20 uploads.",
		],
		[
			{ kind: 'network' },
			"The upload didn't go through, so the import wasn't started. Check your connection and try again: it uses another of today's 20 uploads. If it keeps failing, the file storage may not accept uploads from this site yet.",
		],
		[
			{ kind: 'aborted' },
			"Upload cancelled: the import wasn't started. Start it again when you're ready: it uses another of today's 20 uploads.",
		],
	])('WHEN the failure is %o THEN the copy is the spec’s', (failure, copy) => {
		expect(uploadFailureMessage(failure)).toBe(copy);
	});
});
