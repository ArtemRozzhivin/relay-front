import type { JSX } from 'react';

import { JobDetailsLoading } from '@/_pages/job-details';

// A dynamic route is prefetched only up to a loading boundary, and only when it has one.
export default function Loading(): JSX.Element {
	return <JobDetailsLoading />;
}
