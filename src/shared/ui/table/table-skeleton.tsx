import type { JSX, ReactNode } from 'react';
import { cva } from 'class-variance-authority';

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

export type TableColumn = string | { label: string; align?: 'left' | 'right' };

const columnHead = cva('', {
	variants: { align: { left: '', right: 'text-right' } },
	defaultVariants: { align: 'left' },
});

const labelOf = (column: TableColumn): string =>
	typeof column === 'string' ? column : column.label;

interface TableColumnsHeaderProps {
	columns: readonly TableColumn[];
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
					<TableHead
						key={labelOf(column)}
						className={columnHead({
							align: typeof column === 'string' ? undefined : column.align,
						})}
					>
						{labelOf(column)}
					</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}

interface TableSkeletonProps {
	columns: readonly TableColumn[];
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
								<TableCell key={labelOf(column)}>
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
