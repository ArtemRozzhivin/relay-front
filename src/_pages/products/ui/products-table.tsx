import type { JSX } from 'react';

import type { Product } from '@/entities/product';

import { Table, TableBody } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { ProductRow } from './product-row';
import { ProductsTableHeader } from './products-table-header';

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
			<ProductsTableHeader />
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
