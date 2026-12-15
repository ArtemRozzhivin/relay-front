import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';
import { formatDate } from '@/shared/lib';
import { Table, TableBody, TableRow } from '@/shared/ui';

import { apiKey } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { API_KEY_COLUMNS } from '../config/api-key-columns';
import type { ApiKey } from '../model/api-key';
import { ApiKeyCells } from './api-key-cells';

const KEY = apiKey({
	name: 'Shop sync',
	prefix: 'relay_AbC123',
	scopes: ['read'],
	createdAt: '2026-12-05T08:00:00.000Z',
	lastUsedAt: null,
	revokedAt: null,
});

function renderCells(
	key: ApiKey,
	{
		emphasizeName,
		offersUpgrade,
	}: { emphasizeName?: boolean; offersUpgrade?: boolean } = {},
): HTMLElement[] {
	renderWithProviders(
		<Table>
			<TableBody>
				<TableRow>
					<ApiKeyCells
						apiKey={key}
						emphasizeName={emphasizeName}
						offersUpgrade={offersUpgrade}
					/>
				</TableRow>
			</TableBody>
		</Table>,
	);
	return screen.getAllByRole('cell');
}

describe('ApiKeyCells', () => {
	it('WHEN a key’s cells are shown THEN there is one per column, in the columns’ order', () => {
		const cells = renderCells(KEY);

		expect(API_KEY_COLUMNS).toStrictEqual([
			'Name',
			'Key',
			'Scopes',
			'Created',
			'Last used',
			'Status',
		]);
		expect(cells).toHaveLength(API_KEY_COLUMNS.length);
		expect(cells[0]).toHaveTextContent('Shop sync');
		expect(cells[1]).toHaveTextContent('relay_AbC123…');
		expect(
			within(cells[2]).getByRole('list', { name: 'Scopes' }),
		).toHaveTextContent('Read');
		expect(cells[3]).toHaveTextContent(formatDate(KEY.createdAt));
		expect(cells[4]).toHaveTextContent('Never');
		expect(cells[5]).toHaveTextContent('Active');
	});

	it('WHEN the name leads the row THEN it is emphasized', () => {
		expect(renderCells(KEY)[0]).toHaveClass('font-medium');
	});

	it('WHEN another column, such as the owner, leads the row THEN the name is not emphasized', () => {
		expect(renderCells(KEY, { emphasizeName: false })[0]).not.toHaveClass(
			'font-medium',
		);
	});

	it('WHEN the key is off on its plan and an upgrade is offered THEN its status links to billing', () => {
		const cells = renderCells(
			{ ...KEY, disabledAt: '2026-12-10T09:00:00.000Z' },
			{ offersUpgrade: true },
		);

		expect(cells[5]).toHaveTextContent('Off on your plan');
		expect(
			within(cells[5]).getByRole('link', { name: 'upgrade to use it' }),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
	});

	it('WHEN the key is off on its plan and no upgrade is offered THEN its status has no link', () => {
		const cells = renderCells({
			...KEY,
			disabledAt: '2026-12-10T09:00:00.000Z',
		});

		expect(cells[5]).toHaveTextContent('Off on your plan');
		expect(within(cells[5]).queryByRole('link')).not.toBeInTheDocument();
	});
});
