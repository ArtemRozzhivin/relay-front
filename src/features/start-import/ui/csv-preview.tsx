'use client';

import { type JSX, memo, useState } from 'react';

import { cn } from '@/shared/lib';
import {
	Button,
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
	CLAMPED_CELL_CHARS,
	moreColumnsNote,
	PREVIEW_COLUMNS,
	previewCaption,
	previewRowsNote,
	START_IMPORT_COPY,
} from '../config';
import {
	type CheckedCsv,
	csvColumnHeadings,
	type PreviewColumnKind,
	previewColumnKind,
	previewImageUrl,
} from '../lib';
import { CsvImageCell } from './csv-image-cell';

// Widths sit on a block inside the cell: a table cell's own min-width is only a hint to the layout.
const CELL_TEXT: Record<PreviewColumnKind, string> = {
	sku: 'font-mono text-body-xs whitespace-nowrap',
	name: 'min-w-36 max-w-60 font-medium wrap-break-word',
	price: 'text-right',
	description:
		'min-w-52 max-w-80 text-body-xs text-muted-foreground wrap-break-word',
	image: '',
	other: 'max-w-60 wrap-break-word',
};

const CLAMP = 'line-clamp-2';

type CsvPreviewProps = {
	fileName: string;
	csv: CheckedCsv;
	rowsAreEstimated?: boolean;
};

// Memoised: the upload's progress re-renders the flow, never the file or its preview.
export const CsvPreview = memo(function CsvPreview({
	fileName,
	csv,
	rowsAreEstimated = false,
}: CsvPreviewProps): JSX.Element {
	const [showFullText, setShowFullText] = useState(false);
	const columns = csv.header.cells.slice(0, PREVIEW_COLUMNS);
	// From every cell: a column past the preview's last can still be the one Relay reads instead.
	const headings = csvColumnHeadings(csv.header.cells);
	const hiddenColumns = csv.header.columns - columns.length;
	const { rows } = csv;
	const kinds = columns.map((cell, column) =>
		headings[column].isImported ? previewColumnKind(cell) : 'other',
	);
	const canClamp = rows.some((row) =>
		kinds.some(
			(kind, column) =>
				kind !== 'image' && (row[column] ?? '').length > CLAMPED_CELL_CHARS,
		),
	);
	const clamp = showFullText ? undefined : CLAMP;
	const rowsNote = previewRowsNote(
		rows.length,
		csv.estimatedRows,
		rowsAreEstimated,
	);

	return (
		// Not a landmark itself: the table's scroll region is the one named Preview.
		<div className="flex flex-col border-t border-border">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
				<div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
					<H2>{START_IMPORT_COPY.previewTitle}</H2>
					<Text
						as="span"
						size="xs"
						variant="secondary"
						className="font-mono break-all"
					>
						{fileName}
					</Text>
				</div>
				<div className="flex items-center gap-3">
					{rowsNote === null ? null : (
						<Text as="span" size="xs" variant="secondary">
							{rowsNote}
						</Text>
					)}
					{canClamp ? (
						<Button
							type="button"
							variant="outline"
							color="secondary"
							size="xs"
							aria-pressed={showFullText}
							onClick={() => setShowFullText((shown) => !shown)}
						>
							{START_IMPORT_COPY.showFullText}
						</Button>
					) : null}
				</div>
			</div>
			<div className="border-t border-border">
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
										className={cn(
											'max-w-60 whitespace-normal wrap-break-word',
											kinds[column] === 'price' && 'text-right',
											!isImported && 'font-normal',
										)}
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
									const kind = kinds[column];
									const imageUrl =
										kind === 'image' ? previewImageUrl(cell) : null;

									return (
										<TableCell key={column} className="whitespace-normal">
											{imageUrl === null ? (
												<div
													className={cn(
														CELL_TEXT[kind],
														!headings[column].isImported &&
															'text-muted-foreground',
														clamp,
													)}
												>
													{cell}
												</div>
											) : (
												<CsvImageCell
													url={imageUrl}
													text={cell}
													clampClassName={clamp}
												/>
											)}
										</TableCell>
									);
								})}
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
			{hiddenColumns > 0 || rows.length === 0 ? (
				<div className="flex flex-col gap-1 border-t border-border px-4 py-3">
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
			) : null}
		</div>
	);
});
