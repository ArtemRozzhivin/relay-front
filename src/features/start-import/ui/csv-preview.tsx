import { type JSX, memo } from 'react';

import { cn } from '@/shared/lib';
import {
	H2,
	Table,
	TableBody,
	TableCaption,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
} from '@/shared/ui';

import {
	moreColumnsNote,
	PREVIEW_COLUMNS,
	previewCaption,
	START_IMPORT_COPY,
} from '../config';
import {
	type CheckedCsv,
	csvColumnHeadings,
	isImageUrlColumn,
	previewImageUrl,
} from '../lib';
import { CsvImageCell } from './csv-image-cell';

// Wrapped, not cut: a tooltip is out of reach of the keyboard and touch, and the table scrolls anyway.
const WRAPPED_CELL = 'max-w-60 whitespace-normal wrap-break-word';

type CsvPreviewProps = {
	fileName: string;
	csv: CheckedCsv;
};

// Memoised: the upload's progress re-renders the flow, never the file or its preview.
export const CsvPreview = memo(function CsvPreview({
	fileName,
	csv,
}: CsvPreviewProps): JSX.Element {
	const columns = csv.header.cells.slice(0, PREVIEW_COLUMNS);
	// From every cell: a column past the preview's last can still be the one Relay reads instead.
	const headings = csvColumnHeadings(csv.header.cells);
	const hiddenColumns = csv.header.columns - columns.length;
	const { rows } = csv;
	const isImageColumn = columns.map(
		(cell, column) => headings[column].isImported && isImageUrlColumn(cell),
	);

	return (
		// Not a landmark itself: the table's scroll region is the one named Preview.
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap items-baseline gap-x-2">
				<H2>{START_IMPORT_COPY.previewTitle}</H2>
				<Text as="span" size="sm" variant="secondary" className="break-all">
					{fileName}
				</Text>
			</div>
			<Table scrollRegionLabel={START_IMPORT_COPY.previewTitle}>
				<TableCaption className="sr-only">
					{previewCaption(rows.length)}
				</TableCaption>
				<TableHeader>
					<TableRow>
						{columns.map((_, column) => {
							const { label, isImported } = headings[column];

							return (
								<TableHead
									key={column}
									className={cn(WRAPPED_CELL, !isImported && 'font-normal')}
								>
									{label}
									{isImported ? null : (
										<>
											{' '}
											<Text
												as="span"
												size="xs"
												variant="secondary"
												className="block"
											>
												{START_IMPORT_COPY.notImported}
											</Text>
										</>
									)}
								</TableHead>
							);
						})}
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.map((row, index) => (
						<TableRow key={index}>
							{/* The API ignores cells past the header's last column, so the preview does too. */}
							{columns.map((_, column) => {
								const cell = row[column] ?? '';
								const imageUrl = isImageColumn[column]
									? previewImageUrl(cell)
									: null;

								return (
									<TableCell
										key={column}
										className={cn(
											WRAPPED_CELL,
											!headings[column].isImported && 'text-muted-foreground',
										)}
									>
										{imageUrl === null ? (
											cell
										) : (
											<CsvImageCell url={imageUrl} text={cell} />
										)}
									</TableCell>
								);
							})}
						</TableRow>
					))}
				</TableBody>
			</Table>
			{hiddenColumns > 0 ? (
				<Text size="sm" variant="secondary">
					{moreColumnsNote(hiddenColumns)}
				</Text>
			) : null}
			{rows.length === 0 ? (
				<Text size="sm" variant="secondary">
					{START_IMPORT_COPY.noRows}
				</Text>
			) : null}
		</div>
	);
});
