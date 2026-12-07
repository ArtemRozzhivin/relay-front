import type { JSX } from 'react';

import {
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableRow,
	Text,
} from '@/shared/ui';

import {
	DEAD_LETTERS_TABLE_COLUMNS,
	DeadLettersTableHeader,
} from './dead-letters-table-header';

const SKELETON_ROWS = 5;

const LOADING_LABEL = 'Loading failed jobs…';

type DeadLettersTableSkeletonProps = {
	className?: string;
};

export function DeadLettersTableSkeleton({
	className,
}: DeadLettersTableSkeletonProps): JSX.Element {
	return (
		<div className={className} aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{LOADING_LABEL}
			</Text>
			<Table aria-hidden="true">
				<DeadLettersTableHeader />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{DEAD_LETTERS_TABLE_COLUMNS.map((column) => (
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
