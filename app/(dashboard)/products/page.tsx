import type { JSX } from 'react';
import type { Metadata } from 'next';

import { ProductsPage } from '@/_pages/products';

export const metadata: Metadata = { title: 'Products' };

export default function Page(): JSX.Element {
	return <ProductsPage />;
}
