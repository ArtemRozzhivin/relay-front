import type { JSX } from 'react';
import type { Metadata } from 'next';

import { PlaygroundPage } from '@/_pages/playground';

export const metadata: Metadata = { title: 'Playground' };

export default function Page(): JSX.Element {
	return <PlaygroundPage />;
}
