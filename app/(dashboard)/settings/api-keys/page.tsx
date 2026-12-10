import type { JSX } from 'react';
import type { Metadata } from 'next';

import { ApiKeysPage } from '@/_pages/api-keys';

export const metadata: Metadata = { title: 'API keys' };

export default function Page(): JSX.Element {
	return <ApiKeysPage />;
}
