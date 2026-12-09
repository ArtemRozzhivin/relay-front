import type { JSX } from 'react';
import type { Metadata } from 'next';

import { ImportHistoryPage } from '@/_pages/import-history';

export const metadata: Metadata = { title: 'Imports' };

export default function Page(): JSX.Element {
	return <ImportHistoryPage />;
}
