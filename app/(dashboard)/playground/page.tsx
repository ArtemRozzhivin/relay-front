import type { JSX } from 'react';
import { notFound } from 'next/navigation';

import { PlaygroundPage } from '@/_pages/playground';

import { TEST_JOB_TYPES_ENABLED } from '@/shared/config';

export default function Page(): JSX.Element {
	if (!TEST_JOB_TYPES_ENABLED) {
		notFound();
	}

	return <PlaygroundPage />;
}
