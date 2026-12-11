import type { JSX } from 'react';

import type { Product } from '@/entities/product';

import { Table, TableBody, TableColumnsHeader } from '@/shared/ui';

import { PRODUCTS_COPY, PRODUCTS_TABLE_COLUMNS } from '../config';
import { ProductRow } from './product-row';

type ProductsTableProps = {
	products: readonly Product[];
	processing: boolean;
	onOpen: (productId: string) => void;
	onExpired: () => void;
};

export function ProductsTable({
	products,
	processing,
	onOpen,
	onExpired,
}: ProductsTableProps): JSX.Element {
	return (
		<Table aria-label={PRODUCTS_COPY.tableLabel}>
			<TableColumnsHeader columns={PRODUCTS_TABLE_COLUMNS} />
			<TableBody>
				{products.map((product) => (
					<ProductRow
						key={product.id}
						product={product}
						processing={processing}
						onOpen={onOpen}
						onExpired={onExpired}
					/>
				))}
			</TableBody>
		</Table>
	);
}
