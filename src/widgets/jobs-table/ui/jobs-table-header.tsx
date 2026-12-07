import type { JSX } from 'react';

import { TableHead, TableHeader, TableRow, Text } from '@/shared/ui';

export const JOBS_TABLE_COLUMNS = [
	'Type',
	'Status',
	'Progress',
	'Attempts',
	'Created',
	'Pipeline',
] as const;

export function JobsTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{JOBS_TABLE_COLUMNS.map((column) => (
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
