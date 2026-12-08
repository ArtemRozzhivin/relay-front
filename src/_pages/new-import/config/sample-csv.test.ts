import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import {
	PREVIEW_ROWS,
	SAMPLE_CSV_HEADER,
} from '@/features/start-import/config';
import { checkCsvFile } from '@/features/start-import/lib';

import { installNodeFormData } from '@/__tests__/test-utils';

import { SAMPLE_CSV_FILE_NAME, SAMPLE_CSV_HREF } from './new-import-copy';

const APPROVED_PHOTOS = [
	'1523275335684-37898b6baf30',
	'1505740420928-5e560c06d30e',
	'1542291026-7eec264c27ff',
	'1526170375885-4d8ecf77b99f',
	'1572635196237-14b3f281503f',
	'1541643600914-78b084683601',
	'1553062407-98eeb64c6a62',
	'1514228742587-6b1558fcca3d',
	'1485955900006-10f4d324d411',
	'1496181133206-80ce9b88a853',
	'1560343090-f0409e92791a',
	'1491553895911-0055eca6402d',
];

const APPROVED_IMAGE_LINKS = new Set(
	APPROVED_PHOTOS.map(
		(id) => `https://images.unsplash.com/photo-${id}?w=800&q=80&fm=jpg`,
	),
);

const RELAY_PRICE = /^\d{1,7}(\.\d{1,2})?$/;
const RELAY_CURRENCY = /^[A-Za-z]{3}$/;

const sampleBytes = () =>
	readFileSync(join(process.cwd(), 'public', SAMPLE_CSV_HREF));

async function checkSample() {
	const check = await checkCsvFile(
		new File([sampleBytes()], SAMPLE_CSV_FILE_NAME, { type: 'text/csv' }),
	);
	if (!check.ok)
		throw new Error(`The sample is refused: ${check.problem.kind}`);
	return check.csv;
}

beforeEach(async () => {
	// The check reads the file with arrayBuffer(), which jsdom's Blob lacks.
	await installNodeFormData();
});

describe('the sample CSV', () => {
	it('WHEN it is checked like a chosen file THEN it passes, with the exact header Relay reads', async () => {
		const { header } = await checkSample();

		expect(header.cells.join(',')).toBe(SAMPLE_CSV_HEADER);
	});

	it('WHEN it is previewed THEN every row of the file shows, and the rows fit the preview', async () => {
		const { rows } = await checkSample();
		const lines = sampleBytes().toString('utf8').trim().split('\n');

		expect(rows).toHaveLength(lines.length - 1);
		expect(rows.length).toBeGreaterThanOrEqual(1);
		expect(rows.length).toBeLessThanOrEqual(PREVIEW_ROWS);
	});

	it('WHEN its rows are read THEN each has a unique sku, a name, a price and currency Relay accepts, a description and an approved image link', async () => {
		const { header, rows } = await checkSample();
		const column = (name: string) => header.cells.indexOf(name);

		for (const row of rows) {
			expect(row).toHaveLength(header.cells.length);
			expect(row[column('sku')].length).toBeGreaterThan(0);
			expect(row[column('sku')].length).toBeLessThanOrEqual(100);
			expect(row[column('name')].length).toBeGreaterThan(0);
			expect(row[column('price')]).toMatch(RELAY_PRICE);
			expect(row[column('currency')]).toMatch(RELAY_CURRENCY);
			expect(row[column('description')].length).toBeGreaterThan(0);
			expect(APPROVED_IMAGE_LINKS).toContain(row[column('imageUrl')]);
		}
		expect(new Set(rows.map((row) => row[column('sku')])).size).toBe(
			rows.length,
		);
	});
});
