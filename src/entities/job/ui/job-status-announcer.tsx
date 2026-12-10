import type { JSX } from 'react';

import { StatusAnnouncer } from '@/shared/ui';

import { jobStatusView } from '../lib';
import type { Job } from '../model/job';

type JobStatusAnnouncerProps = {
	job: Pick<
		Job,
		'status' | 'error' | 'cancelRequested' | 'attempts' | 'maxAttempts'
	>;
};

export function JobStatusAnnouncer({
	job,
}: JobStatusAnnouncerProps): JSX.Element {
	return (
		<StatusAnnouncer message={`Job status: ${jobStatusView(job).label}`} />
	);
}
