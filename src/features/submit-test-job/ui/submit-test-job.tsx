'use client';

import type { JSX } from 'react';

import { RATE_LIMIT_OVER_MESSAGE } from '@/shared/config';
import { useRetryAfterCountdown } from '@/shared/lib/hooks';
import { StatusAnnouncer } from '@/shared/ui';

import { ChargeJobForm } from './charge-job-form';
import { MockJobForm } from './mock-job-form';

export function SubmitTestJob(): JSX.Element {
	// Shared: both forms post to the one route whose counter the wait is for.
	const rateLimit = useRetryAfterCountdown();

	return (
		<div className="grid items-start gap-6 lg:grid-cols-2">
			<MockJobForm rateLimit={rateLimit} />
			<ChargeJobForm rateLimit={rateLimit} />
			{/* One for both cards, so the end of their shared wait is read out once. */}
			<StatusAnnouncer
				message={rateLimit.isBlocked ? '' : RATE_LIMIT_OVER_MESSAGE}
			/>
		</div>
	);
}
