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
