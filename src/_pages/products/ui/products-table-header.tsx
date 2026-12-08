import type { JSX } from 'react';

import { TableHead, TableHeader, TableRow, Text } from '@/shared/ui';

export const PRODUCTS_TABLE_COLUMNS = [
	'Image',
	'SKU',
	'Name',
	'Price',
	'Category and tags',
	'Image status',
] as const;

export function ProductsTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{PRODUCTS_TABLE_COLUMNS.map((column) => (
					<TableHead key={column}>
						<Text as="span" className="font-medium">
							{column}
						</Text>
					</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}
