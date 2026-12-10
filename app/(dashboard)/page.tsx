import type { JSX } from 'react';
import type { Metadata } from 'next';

import { OverviewPage } from '@/_pages/overview';

export const metadata: Metadata = { title: 'Overview' };

export default function Page(): JSX.Element {
	return <OverviewPage />;
}
