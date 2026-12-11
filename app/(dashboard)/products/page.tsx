import type { JSX } from 'react';
import type { Metadata } from 'next';

import { ProductsPage } from '@/_pages/products';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.PRODUCTS };

export default function Page(): JSX.Element {
	return <ProductsPage />;
}
