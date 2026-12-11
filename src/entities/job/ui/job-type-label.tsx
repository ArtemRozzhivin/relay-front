import type { JSX } from 'react';

import { Text } from '@/shared/ui';

import { jobTypeLabel } from '../lib/job-type-label';
import type { JobType } from '../model/job-type';

type JobTypeLabelProps = {
	type: JobType;
	className?: string;
};

export function JobTypeLabel({
	type,
	className,
}: JobTypeLabelProps): JSX.Element {
	return (
		<Text as="span" className={className}>
			{jobTypeLabel(type)}
		</Text>
	);
}
