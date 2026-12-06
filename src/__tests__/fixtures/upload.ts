import type { UploadSlip } from '@/entities/upload';

import { fakeUuid, FIXTURE_USER_ID } from './ids';

const BUCKET = 'example-bucket';

export function uploadSlip(fixture: Partial<UploadSlip> = {}): UploadSlip {
	const key = fixture.key ?? `uploads/${FIXTURE_USER_ID}/${fakeUuid()}.csv`;

	return {
		key,
		url: `https://${BUCKET}.s3.eu-central-1.amazonaws.com/`,
		fields: {
			bucket: BUCKET,
			'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
			'X-Amz-Credential':
				'AKIAIOSFODNN7EXAMPLE/20261201/eu-central-1/s3/aws4_request',
			'X-Amz-Date': '20261201T090000Z',
			key,
			Policy: 'eyJ0ZXN0IjoidGhpcyBpcyBub3QgYSByZWFsIHBvbGljeSJ9',
			'X-Amz-Signature': '0'.repeat(64),
		},
		expiresAt: '2026-12-01T09:01:00.000Z',
		maxBytes: 52_428_800,
		...fixture,
	};
}
