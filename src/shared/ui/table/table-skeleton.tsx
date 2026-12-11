import type { JSX } from 'react';

import { Skeleton } from '../skeleton';
import { Text } from '../text';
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
}

export function TableColumnsHeader({
	columns,
}: TableColumnsHeaderProps): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{columns.map((column) => (
					<TableHead key={column}>
						<Text as="span" className="font-medium">
							{column}
						</Text>
					</TableHead>
				))}
			</TableRow>
		</TableHeader>
	);
}

interface TableSkeletonProps {
	columns: readonly string[];
	loadingLabel: string;
	rows?: number;
	className?: string;
}

export function TableSkeleton({
	columns,
	loadingLabel,
	rows = SKELETON_ROWS,
	className,
}: TableSkeletonProps): JSX.Element {
	return (
		<div className={className} aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{loadingLabel}
			</Text>
			<Table aria-hidden="true">
				<TableColumnsHeader columns={columns} />
				<TableBody>
					{Array.from({ length: rows }, (_, row) => (
						<TableRow key={row}>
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
