import { describe, expect, it } from 'vitest';

import type { RelayError } from '@/shared/types';

import { readBlobText } from '@/__tests__/downloads';

import {
	attachmentFileName,
	isAnswerCutShort,
	readFileOrEnvelope,
} from './file-response';

const unknownError = (status: number | null): RelayError => ({
	kind: 'unknown',
	status,
	code: 'UNKNOWN_ERROR',
	message: 'Something went wrong. Please try again.',
	details: [],
	requestId: null,
	retryAfterSeconds: null,
	receivedAt: null,
	isCap: false,
});

describe('attachmentFileName', () => {
	it.each([
		[
			'attachment; filename="products-2026-12-21.csv"',
			'products-2026-12-21.csv',
		],
		['attachment; filename=products-2026-12-21.csv', 'products-2026-12-21.csv'],
		['attachment;filename="a \\"b\\".csv"', 'a "b".csv'],
		[
			`attachment; filename="fallback.csv"; filename*=UTF-8''caf%C3%A9.csv`,
			'café.csv',
		],
		[
			`attachment; filename*=UTF-8''%E0%A4%A; filename="fallback.csv"`,
			'fallback.csv',
		],
		['attachment; filename="../../etc/products.csv"', 'products.csv'],
		['attachment; filename="C:\\\\temp\\\\products.csv"', 'products.csv'],
		['attachment; filename="pro\u0007ducts.csv"', 'products.csv'],
	])('WHEN the header is %s THEN the name is %s', (header, name) => {
		expect(attachmentFileName(header)).toBe(name);
	});

	it.each([
		null,
		undefined,
		'',
		'attachment',
		'inline; name="products.csv"',
		'attachment; filename=""',
		'attachment; filename="folder/"',
	])('WHEN the header is %o THEN there is no name', (header) => {
		expect(attachmentFileName(header)).toBeNull();
	});
});

describe('readFileOrEnvelope', () => {
	it('WHEN the answer succeeds THEN its body comes whole as a Blob, the byte order mark kept', async () => {
		const file = await readFileOrEnvelope(
			new Response('\uFEFFsku,name\nA-1,Mug\n', {
				headers: { 'Content-Type': 'text/csv; charset=utf-8' },
			}),
		);

		expect(file).toBeInstanceOf(Blob);
		expect(await readBlobText(file as Blob)).toBe('\uFEFFsku,name\nA-1,Mug\n');
	});

	it('WHEN the answer fails THEN its body is read as the JSON envelope', async () => {
		const envelope = {
			success: false,
			error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
			requestId: 'req-1',
		};

		expect(
			await readFileOrEnvelope(
				new Response(JSON.stringify(envelope), { status: 500 }),
			),
		).toStrictEqual(envelope);
	});

	it('WHEN a failure has no body THEN it reads as null', async () => {
		expect(
			await readFileOrEnvelope(new Response(null, { status: 502 })),
		).toBeNull();
	});
});

describe('isAnswerCutShort', () => {
	it('WHEN an unknown error kept the 200 its answer began with THEN the answer was cut short', () => {
		expect(isAnswerCutShort(unknownError(200))).toBe(true);
	});

	it.each([null, 502])(
		'WHEN an unknown error has status %o THEN it is not a cut answer',
		(status) => {
			expect(isAnswerCutShort(unknownError(status))).toBe(false);
		},
	);

	it('WHEN Relay answered its own error THEN it is not a cut answer', () => {
		expect(
			isAnswerCutShort({
				...unknownError(500),
				kind: 'api',
				code: 'INTERNAL_ERROR',
			}),
		).toBe(false);
	});
});
