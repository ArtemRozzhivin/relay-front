import type { JSX } from 'react';

import { TableHead, TableHeader, TableRow, Text } from '@/shared/ui';

import { IMPORT_HISTORY_COLUMNS } from '../config';

export function ImportsTableHeader(): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{IMPORT_HISTORY_COLUMNS.map((column) => (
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
