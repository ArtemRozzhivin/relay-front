import type { JSX } from 'react';

import { TableHead, TableHeader, TableRow, Text } from '@/shared/ui';

const DEAD_LETTERS_TABLE_COLUMNS = [
	'Type',
	'Reason',
	'Attempts',
	'Failed',
	'Pipeline',
	'Actions',
] as const;

export function deadLettersTableColumns(
	showPipelineLink: boolean,
): readonly string[] {
	return showPipelineLink
		? DEAD_LETTERS_TABLE_COLUMNS
		: DEAD_LETTERS_TABLE_COLUMNS.filter((column) => column !== 'Pipeline');
}

type DeadLettersTableHeaderProps = {
	showPipelineLink?: boolean;
};

export function DeadLettersTableHeader({
	showPipelineLink = true,
}: DeadLettersTableHeaderProps): JSX.Element {
	return (
		<TableHeader>
			<TableRow>
				{deadLettersTableColumns(showPipelineLink).map((column) => (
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
