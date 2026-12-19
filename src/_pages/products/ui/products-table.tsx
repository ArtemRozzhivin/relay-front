import type { JSX, Ref } from 'react';

import type { Product } from '@/entities/product';

import { cn } from '@/shared/lib';
import {
	Checkbox,
	Table,
	TableBody,
	TableHead,
	TableHeader,
	TableRow,
} from '@/shared/ui';

import { PRODUCTS_COPY, PRODUCTS_TABLE_COLUMNS } from '../config';
import type { SelectAllState } from '../model';
import { ProductRow } from './product-row';

type ProductsTableProps = {
	products: readonly Product[];
	selectedSkus: ReadonlySet<string>;
	allState: SelectAllState;
	selectAllRef?: Ref<HTMLButtonElement>;
	processing: boolean;
	onSelect: (sku: string, checked: boolean) => void;
	onSelectAll: (checked: boolean) => void;
	onOpen: (productId: string) => void;
	onExpired: () => void;
};

export function ProductsTable({
	products,
	selectedSkus,
	allState,
	selectAllRef,
	processing,
	onSelect,
	onSelectAll,
	onOpen,
	onExpired,
}: ProductsTableProps): JSX.Element {
	return (
		<Table aria-label={PRODUCTS_COPY.tableLabel}>
			<TableHeader>
				<TableRow>
					<TableHead className="w-px">
						<Checkbox
							ref={selectAllRef}
							checked={allState}
							onCheckedChange={(checked) => onSelectAll(checked === true)}
							aria-label={PRODUCTS_COPY.selectAll}
						/>
					</TableHead>
					{PRODUCTS_TABLE_COLUMNS.map((column) => (
						<TableHead
							key={column}
							className={cn(column === 'Price' && 'text-right')}
						>
							{column}
						</TableHead>
					))}
				</TableRow>
			</TableHeader>
			<TableBody>
				{products.map((product) => (
					<ProductRow
						key={product.id}
						product={product}
						selected={selectedSkus.has(product.sku)}
						processing={processing}
						onSelect={onSelect}
						onOpen={onOpen}
						onExpired={onExpired}
					/>
				))}
			</TableBody>
		</Table>
	);
}
