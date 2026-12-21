import type { GetProductsFilters } from './get-products';

export type ExportProductsArgs = GetProductsFilters;

export type ProductsExport = {
	objectUrl: string;
	fileName: string;
};
