import type { JSX } from 'react';

import { TableHead, TableHeader, TableRow, Text } from '@/shared/ui';

export const DEAD_LETTERS_TABLE_COLUMNS = [
	'Type',
	'Reason',
	'Attempts',
	'Failed',
	'Pipeline',
	'Actions',
] as const;

export function DeadLettersTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{DEAD_LETTERS_TABLE_COLUMNS.map((column) => (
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
