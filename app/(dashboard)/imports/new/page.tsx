import type { JSX } from 'react';
import type { Metadata } from 'next';

import { NewImportPage } from '@/_pages/new-import';

export const metadata: Metadata = { title: 'New import' };

export default function Page(): JSX.Element {
	return <NewImportPage />;
}
