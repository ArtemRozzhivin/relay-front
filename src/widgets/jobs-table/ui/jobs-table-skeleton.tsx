import type { JSX } from 'react';

import {
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableRow,
	Text,
} from '@/shared/ui';

import { JOBS_TABLE_COLUMNS, JobsTableHeader } from './jobs-table-header';

const SKELETON_ROWS = 5;

const LOADING_LABEL = 'Loading jobs…';

type JobsTableSkeletonProps = {
	className?: string;
};

export function JobsTableSkeleton({
	className,
}: JobsTableSkeletonProps): JSX.Element {
	return (
		<div className={className} aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{LOADING_LABEL}
			</Text>
			<Table aria-hidden="true">
				<JobsTableHeader />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{JOBS_TABLE_COLUMNS.map((column) => (
								<TableCell key={column}>
									<Skeleton className="h-4 w-full min-w-16" />
								</TableCell>
							))}
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}
