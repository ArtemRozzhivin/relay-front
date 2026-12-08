import { beforeEach, describe, expect, it } from 'vitest';

import { installNodeFormData } from '@/__tests__/test-utils';

import { checkCsvFile } from './check-csv-file';
import { readCsvPreview } from './read-csv-preview';
import { renameHeader } from './rename-header';

// Copied into this realm's Uint8Array: TextEncoder hands out another realm's, which toStrictEqual tells apart.
const encode = (text: string) =>
	Uint8Array.from(new TextEncoder().encode(text));

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

const csvFile = (parts: BlobPart[], name = 'export.csv') =>
	new File(parts, name, { type: 'text/csv' });

async function headerOf(file: File) {
	const { header } = await readCsvPreview(file);
	if (header === null) throw new Error('the fixture has no header');
	return header;
}

beforeEach(async () => {
	// jsdom's Blob can't arrayBuffer() or hold another Blob's bytes; Node's can.
	await installNodeFormData();
});

describe('renameHeader', () => {
	it('WHEN a header with a BOM and multi-byte names is renamed THEN the rows after it are unchanged, byte for byte', async () => {
		const rows = 'A-1,Tasse für Kaffee,9.50,EUR\r\nB-2,Ü-Becher,4.00,EUR\r\n';
		const file = csvFile([
			'﻿',
			'Artikel,Bezeichnung,Preis €,Währung\r\n',
			rows,
		]);

		const renamed = renameHeader(file, await headerOf(file), [
			'sku',
			'name',
			'price',
			'currency',
		]);

		expect(await bytesOf(renamed)).toStrictEqual(
			encode(`sku,name,price,currency\r\n${rows}`),
		);
	});

	it('WHEN the old header ended in LF THEN the new header ends in LF', async () => {
		const file = csvFile(['Code,Title,Cost,Curr\nA-1,Mug,9.50,EUR\n']);

		const renamed = renameHeader(file, await headerOf(file), [
			'sku',
			'name',
			'price',
			'currency',
		]);

		expect(await renamed.text()).toBe(
			'sku,name,price,currency\nA-1,Mug,9.50,EUR\n',
		);
	});

	it('WHEN the header is not valid UTF-8 THEN the rows after it are still unchanged, byte for byte', async () => {
		const latin1Header = new Uint8Array([
			...encode('Code,Pr'),
			0xe9,
			...encode('is,Titel,W\n'),
		]);
		const latin1Rows = new Uint8Array([
			...encode('A-1,9.50,Caf'),
			0xe9,
			...encode(',EUR\n'),
		]);
		const file = csvFile([latin1Header, latin1Rows]);

		const renamed = renameHeader(file, await headerOf(file), [
			'sku',
			'price',
			'name',
			'currency',
		]);

		expect(await bytesOf(renamed)).toStrictEqual(
			new Uint8Array([...encode('sku,price,name,currency\n'), ...latin1Rows]),
		);
	});

	it('WHEN a new name holds a comma or a quote THEN it is quoted, as CSV escapes it', async () => {
		const file = csvFile(['a,b,c\n1,2,3\n']);

		const renamed = renameHeader(file, await headerOf(file), [
			'sku',
			'name, short',
			'say "hi"',
		]);

		expect(await renamed.text()).toBe(
			'sku,"name, short","say ""hi"""\n1,2,3\n',
		);
	});

	it('WHEN the renamed file is checked THEN it passes with the new header and the same rows', async () => {
		const file = csvFile(['Code,Title,Cost,Curr\nA-1,Mug,9.50,EUR\n']);
		const header = await headerOf(file);

		const renamed = renameHeader(file, header, [
			'sku',
			'name',
			'price',
			'currency',
		]);
		const check = await checkCsvFile(
			new File([renamed], 'export.csv', { type: renamed.type }),
		);

		expect(check).toStrictEqual({
			ok: true,
			csv: {
				header: {
					cells: ['sku', 'name', 'price', 'currency'],
					columns: 4,
					bytes: 24,
					lineEnding: '\n',
				},
				rows: [['A-1', 'Mug', '9.50', 'EUR']],
			},
		});
	});
});
