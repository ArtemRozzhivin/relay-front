'use client';

import { type DragEvent, type JSX, useId, useState } from 'react';
import { cva } from 'class-variance-authority';
import { FileUp } from 'lucide-react';

import { Notice, Text } from '@/shared/ui';

import { chosenFileDescription, START_IMPORT_COPY } from '../config';

const dropZoneVariants = cva(
	'flex rounded-lg border border-dashed transition-colors has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
	{
		variants: {
			size: {
				full: 'flex-col items-center gap-3 px-6 py-14 text-center',
				compact: 'flex-row items-center gap-3 px-4 py-3 text-left',
			},
			look: {
				idle: 'cursor-pointer border-control-border/70 hover:border-primary-text hover:bg-accent/60',
				dragging: 'cursor-pointer border-primary-text bg-accent',
				invalid:
					'cursor-pointer border-destructive-text/70 hover:border-destructive-text hover:bg-accent/60',
				disabled: 'cursor-not-allowed border-control-border/70 opacity-50',
			},
		},
		defaultVariants: { size: 'full', look: 'idle' },
	},
);

const iconTileVariants = cva(
	'flex shrink-0 items-center justify-center rounded-lg bg-accent text-primary-text',
	{
		variants: {
			size: {
				full: 'size-11 [&_svg]:size-5',
				compact: 'size-9 [&_svg]:size-4',
			},
		},
		defaultVariants: { size: 'full' },
	},
);

type CsvDropZoneProps = {
	disabled: boolean;
	fileName: string | null;
	problem: string | null;
	onFiles: (files: File[]) => void;
};

export function CsvDropZone({
	disabled,
	fileName,
	problem,
	onFiles,
}: CsvDropZoneProps): JSX.Element {
	const inputId = useId();
	const titleId = useId();
	const hintId = useId();
	const fileId = useId();
	const problemId = useId();
	const [isDragging, setIsDragging] = useState(false);

	const onDragOver = (event: DragEvent<HTMLLabelElement>) => {
		// Without preventDefault the browser opens a dropped file instead of handing it over.
		event.preventDefault();
		if (!disabled) setIsDragging(true);
	};
	const onDragLeave = (event: DragEvent<HTMLLabelElement>) => {
		if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
			setIsDragging(false);
		}
	};
	const onDrop = (event: DragEvent<HTMLLabelElement>) => {
		event.preventDefault();
		setIsDragging(false);
		if (!disabled) onFiles(Array.from(event.dataTransfer.files));
	};

	const look = disabled
		? 'disabled'
		: isDragging
			? 'dragging'
			: problem
				? 'invalid'
				: 'idle';
	const size = fileName === null ? 'full' : 'compact';
	const describedBy = [
		hintId,
		fileName === null ? null : fileId,
		problem ? problemId : null,
	]
		.filter((id) => id !== null)
		.join(' ');

	return (
		<div className="flex flex-col gap-2">
			<label
				htmlFor={inputId}
				className={dropZoneVariants({ size, look })}
				onDragOver={onDragOver}
				onDragLeave={onDragLeave}
				onDrop={onDrop}
			>
				<span aria-hidden className={iconTileVariants({ size })}>
					<FileUp />
				</span>
				<span className="flex min-w-0 flex-col gap-0.5">
					<Text as="span" id={titleId} className="font-medium">
						{START_IMPORT_COPY.dropTitle}
					</Text>
					<Text as="span" id={hintId} size="xs" variant="secondary">
						{START_IMPORT_COPY.dropHint}
					</Text>
				</span>
				<input
					id={inputId}
					type="file"
					accept=".csv,text/csv"
					className="sr-only"
					disabled={disabled}
					// Named by the title alone: the label also wraps the hint, which is the description.
					aria-labelledby={titleId}
					aria-invalid={problem ? true : undefined}
					aria-describedby={describedBy}
					onChange={(event) => {
						const files = Array.from(event.target.files ?? []);
						// Cleared, so choosing the same file again after a failure still fires a change.
						event.target.value = '';
						onFiles(files);
					}}
				/>
			</label>
			{/* The input's value is cleared after each choice, so it would say no file is chosen. */}
			{fileName === null ? null : (
				<span id={fileId} className="sr-only">
					{chosenFileDescription(fileName)}
				</span>
			)}
			{problem ? (
				<Notice id={problemId} role="alert" tone="destructive">
					{problem}
				</Notice>
			) : null}
		</div>
	);
}
