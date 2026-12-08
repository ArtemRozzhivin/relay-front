import type { JSX } from 'react';

import {
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableRow,
	Text,
} from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import {
	PRODUCTS_TABLE_COLUMNS,
	ProductsTableHeader,
} from './products-table-header';

const SKELETON_ROWS = 5;

export function ProductsTableSkeleton(): JSX.Element {
	return (
		<div aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{PRODUCTS_COPY.loading}
			</Text>
			<Table aria-hidden="true">
				<ProductsTableHeader />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{PRODUCTS_TABLE_COLUMNS.map((column) => (
								<TableCell key={column}>
									<Skeleton className="h-4 w-full min-w-16" />
								</TableCell>
							))}
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}
