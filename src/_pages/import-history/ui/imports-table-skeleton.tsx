import type { JSX } from 'react';

import {
	Skeleton,
	Table,
	TableBody,
	TableCell,
	TableRow,
	Text,
} from '@/shared/ui';

import { IMPORT_HISTORY_COLUMNS, IMPORT_HISTORY_COPY } from '../config';
import { ImportsTableHeader } from './imports-table-header';

const SKELETON_ROWS = 5;

export function ImportsTableSkeleton(): JSX.Element {
	return (
		<div aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{IMPORT_HISTORY_COPY.loading}
			</Text>
			<Table aria-hidden="true">
				<ImportsTableHeader />
				<TableBody>
					{Array.from({ length: SKELETON_ROWS }, (_, row) => (
						<TableRow key={row}>
							{IMPORT_HISTORY_COLUMNS.map((column) => (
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
