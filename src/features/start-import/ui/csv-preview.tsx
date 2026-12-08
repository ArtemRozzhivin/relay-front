import { type JSX, useId } from 'react';

import {
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
} from '@/shared/ui';

import { previewCaption, START_IMPORT_COPY } from '../config';
import type { CheckedCsv } from '../lib';

type CsvPreviewProps = {
	fileName: string;
	csv: CheckedCsv;
};

export function CsvPreview({ fileName, csv }: CsvPreviewProps): JSX.Element {
	const titleId = useId();
	const columns = csv.header.cells;
	const { rows } = csv;

	return (
		<section aria-labelledby={titleId} className="flex flex-col gap-2">
			<div className="flex flex-wrap items-baseline gap-x-2">
				<Text as="h2" id={titleId} size="lg" className="font-semibold">
					{START_IMPORT_COPY.previewTitle}
				</Text>
				<Text as="span" size="sm" variant="secondary" className="break-all">
					{fileName}
				</Text>
			</div>
			<Table>
				<TableCaption className="sr-only">
					{previewCaption(rows.length)}
				</TableCaption>
				<TableHeader>
					<TableRow>
						{columns.map((cell, column) => (
							<TableHead key={column}>{cell}</TableHead>
						))}
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.map((row, index) => (
						<TableRow key={index}>
							{/* The API ignores cells past the header's last column, so the preview does too. */}
							{columns.map((_, column) => (
								<TableCell
									key={column}
									className="max-w-60 truncate"
									title={row[column]}
								>
									{row[column] ?? ''}
								</TableCell>
							))}
						</TableRow>
					))}
				</TableBody>
			</Table>
			{rows.length === 0 ? (
				<Text size="sm" variant="secondary">
					{START_IMPORT_COPY.noRows}
				</Text>
			) : null}
		</section>
	);
}
