'use client';

import { type DragEvent, type JSX, useId, useState } from 'react';
import { cva } from 'class-variance-authority';
import { FileUp } from 'lucide-react';

import { Text } from '@/shared/ui';

import { START_IMPORT_COPY } from '../config';

const dropZoneVariants = cva(
	'flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
	{
		variants: {
			look: {
				idle: 'cursor-pointer border-border hover:bg-muted',
				dragging: 'cursor-pointer border-primary bg-muted',
				disabled: 'cursor-not-allowed border-border opacity-50',
			},
		},
		defaultVariants: { look: 'idle' },
	},
);

type CsvDropZoneProps = {
	disabled: boolean;
	problem: string | null;
	onFiles: (files: File[]) => void;
};

export function CsvDropZone({
	disabled,
	problem,
	onFiles,
}: CsvDropZoneProps): JSX.Element {
	const inputId = useId();
	const hintId = useId();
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

	const look = disabled ? 'disabled' : isDragging ? 'dragging' : 'idle';

	return (
		<div className="flex flex-col gap-2">
			<label
				htmlFor={inputId}
				className={dropZoneVariants({ look })}
				onDragOver={onDragOver}
				onDragLeave={onDragLeave}
				onDrop={onDrop}
			>
				<FileUp aria-hidden className="size-8 text-muted-foreground" />
				<Text as="span" className="font-medium">
					{START_IMPORT_COPY.dropTitle}
				</Text>
				<Text as="span" id={hintId} size="sm" variant="secondary">
					{START_IMPORT_COPY.dropHint}
				</Text>
				<input
					id={inputId}
					type="file"
					accept=".csv,text/csv"
					className="sr-only"
					disabled={disabled}
					aria-invalid={problem ? true : undefined}
					aria-describedby={problem ? `${hintId} ${problemId}` : hintId}
					onChange={(event) => {
						const files = Array.from(event.target.files ?? []);
						// Cleared, so choosing the same file again after a failure still fires a change.
						event.target.value = '';
						onFiles(files);
					}}
				/>
			</label>
			{problem ? (
				<Text
					id={problemId}
					role="alert"
					size="sm"
					className="text-destructive-text"
				>
					{problem}
				</Text>
			) : null}
		</div>
	);
}
