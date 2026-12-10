import type { JSX } from 'react';

import { Text } from '@/shared/ui';

import { JOB_TYPE_LABELS } from '../config';
import type { JobType } from '../model/job-type';

type JobTypeLabelProps = {
	type: JobType;
	className?: string;
};

export function jobTypeLabel(type: JobType): string {
	// A type the API adds after this build has no label yet, so it shows as the API names it.
	return Object.hasOwn(JOB_TYPE_LABELS, type)
		? JOB_TYPE_LABELS[type]
		: String(type);
}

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
