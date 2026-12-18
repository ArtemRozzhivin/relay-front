import type { JSX } from 'react';
import type { Metadata } from 'next';

import { PipelinesPage } from '@/_pages/pipelines';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.PIPELINES };

export default function Page(): JSX.Element {
	return <PipelinesPage />;
}
