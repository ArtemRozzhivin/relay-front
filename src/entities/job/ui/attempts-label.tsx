import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import { attemptsLabel } from '../lib';
import type { Job } from '../model/job';

type AttemptsLabelProps = {
	job: Pick<Job, 'attempts' | 'maxAttempts'>;
	className?: string;
};

export function AttemptsLabel({
	job,
	className,
}: AttemptsLabelProps): JSX.Element {
	return (
		<Text as="span" className={cn('tabular-nums', className)}>
			{attemptsLabel(job)}
		</Text>
	);
}
