import type { Product } from '../model/product';

type ProductStatuses = Pick<Product, 'image' | 'enrichment'>;

export const hasFailedImageOrCategory = ({
	image,
	enrichment,
}: ProductStatuses): boolean =>
	image?.status === 'FAILED' || enrichment.status === 'FAILED';

export const hasPendingImageOrCategory = ({
	image,
	enrichment,
}: ProductStatuses): boolean =>
	image?.status === 'PENDING' || enrichment.status === 'PENDING';
