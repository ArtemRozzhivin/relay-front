'use client';

import { type JSX, memo, useLayoutEffect, useRef, useState } from 'react';
import { cva } from 'class-variance-authority';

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
	moreColumnsNote,
	PREVIEW_COLUMNS,
	previewCaption,
	previewRowsNote,
	START_IMPORT_COPY,
} from '../config';
import { type CheckedCsv, csvColumnHeadings, previewImageUrl } from '../lib';
import { CsvImageCell } from './csv-image-cell';

// On a heading and its cells alike, so the two line up.
const columnVariants = cva('whitespace-normal', {
	variants: {
		kind: {
			sku: '',
			name: '',
			price: 'text-right',
			description: '',
			image: '',
			other: '',
		},
	},
});

// Widths sit on a block inside the cell: a table cell's own min-width is only a hint to the layout.
const cellTextVariants = cva('', {
	variants: {
		kind: {
			sku: 'font-mono whitespace-nowrap',
			name: 'min-w-36 max-w-60 font-medium wrap-break-word',
			price: '',
			description: 'min-w-52 max-w-80 wrap-break-word',
			image: 'max-w-60 wrap-break-word',
			other: 'max-w-60 wrap-break-word',
		},
	},
});

const CLAMP = 'line-clamp-2';

// A pixel of rounding is not a cut line.
const isCut = (block: HTMLElement): boolean =>
	block.scrollHeight - block.clientHeight > 1;

type CsvPreviewProps = {
	fileName: string;
	csv: CheckedCsv;
};

// Memoised: the upload's progress re-renders the flow, never the file or its preview.
export const CsvPreview = memo(function CsvPreview({
	fileName,
	csv,
}: CsvPreviewProps): JSX.Element {
	const [showFullText, setShowFullText] = useState(false);
	const [hasCutText, setHasCutText] = useState(false);
	// Held from a press until focus leaves: a toggle that vanishes under the keyboard drops focus.
	const [isToggleHeld, setIsToggleHeld] = useState(false);
	const tableRef = useRef<HTMLDivElement>(null);
	// From every cell: a column past the preview's last can still be the one Relay reads instead.
	const headings = csvColumnHeadings(csv.header.cells).slice(
		0,
		PREVIEW_COLUMNS,
	);
	const hiddenColumns = csv.header.columns - headings.length;
	const { rows } = csv;
	const clamp = showFullText ? undefined : CLAMP;
	const rowsNote = previewRowsNote(
		rows.length,
		csv.estimatedRows,
		!csv.rowsAreExact,
	);

	useLayoutEffect(() => {
		const table = tableRef.current;
		// Nothing is cut while the full text shows, and the toggle must stay to cut it again.
		if (showFullText || table === null) return;

		const measure = (): void => {
			const blocks = table.querySelectorAll<HTMLElement>('[data-clamped]');
			setHasCutText(Array.from(blocks).some(isCut));
		};
		measure();
		// A narrower panel, a late font or a picture that fails to load rewraps the cells.
		const observer = new ResizeObserver(measure);
		table.querySelectorAll('td').forEach((cell) => observer.observe(cell));
		return () => observer.disconnect();
	}, [showFullText, csv]);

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
					{hasCutText || showFullText || isToggleHeld ? (
						<Button
							type="button"
							variant="outline"
							color="secondary"
							size="xs"
							onClick={() => {
								setIsToggleHeld(true);
								setShowFullText((shown) => !shown);
							}}
							onBlur={() => setIsToggleHeld(false)}
						>
							{showFullText
								? START_IMPORT_COPY.cutLongText
								: START_IMPORT_COPY.showFullText}
						</Button>
					) : null}
				</div>
			</div>
			<div ref={tableRef} className="border-t border-border">
				<Table scrollRegionLabel={START_IMPORT_COPY.previewTitle}>
					<TableCaption className="sr-only">
						{previewCaption(rows.length)}
					</TableCaption>
					<TableHeader>
						<TableRow>
							{headings.map(({ label, kind, isImported }, column) => (
								<TableHead
									key={column}
									className={cn(
										columnVariants({ kind }),
										'max-w-60 wrap-break-word',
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
							))}
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map((row, index) => (
							<TableRow key={index}>
								{/* The API ignores cells past the header's last column, so the preview does too. */}
								{headings.map(({ kind, isImported }, column) => {
									const cell = row[column] ?? '';
									const imageUrl =
										kind === 'image' ? previewImageUrl(cell) : null;
									// A SKU never wraps, so it is never cut.
									const isClamped = kind !== 'sku';

									return (
										<TableCell
											key={column}
											className={columnVariants({ kind })}
										>
											{imageUrl === null ? (
												<Text
													as="div"
													size={
														kind === 'sku' || kind === 'description'
															? 'xs'
															: 'sm'
													}
													variant={
														kind === 'description' || !isImported
															? 'secondary'
															: 'base'
													}
													data-clamped={isClamped || undefined}
													className={cn(
														cellTextVariants({ kind }),
														isClamped && clamp,
													)}
												>
													{cell}
												</Text>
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
