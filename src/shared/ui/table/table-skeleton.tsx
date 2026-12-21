import type { JSX, ReactNode } from 'react';

import { Skeleton } from '../skeleton';
import { LoadingAnnouncer } from '../status-announcer';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from './table';

const SKELETON_ROWS = 5;

interface TableColumnsHeaderProps {
	columns: readonly string[];
	// A narrow first cell before the named columns, as a select-all checkbox.
	leading?: ReactNode;
}

export function TableColumnsHeader({
	columns,
	leading,
}: TableColumnsHeaderProps): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{leading === undefined ? null : (
					<TableHead className="w-px">{leading}</TableHead>
				)}
				{columns.map((column) => (
					<TableHead key={column}>{column}</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}

interface TableSkeletonProps {
	columns: readonly string[];
	loadingLabel: string;
	rows?: number;
	hasLeadingColumn?: boolean;
	className?: string;
}

export function TableSkeleton({
	columns,
	loadingLabel,
	rows = SKELETON_ROWS,
	hasLeadingColumn = false,
	className,
}: TableSkeletonProps): JSX.Element {
	return (
		<div className={className}>
			<LoadingAnnouncer label={loadingLabel} />
			<Table aria-hidden="true">
				<TableColumnsHeader
					columns={columns}
					leading={hasLeadingColumn ? null : undefined}
				/>
				<TableBody>
					{Array.from({ length: rows }, (_, row) => (
						<TableRow key={row}>
							{hasLeadingColumn ? (
								<TableCell>
									<Skeleton className="size-4" />
								</TableCell>
							) : null}
							{columns.map((column) => (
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
