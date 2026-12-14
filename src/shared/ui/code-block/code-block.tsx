'use client';

import { type JSX, useRef } from 'react';
import { cva } from 'class-variance-authority';

import { cn } from '@/shared/lib';

import { CopyButton } from '../copy-button';

const boxVariants = cva(
	'flex gap-2 rounded-lg border border-border bg-muted p-3',
	{
		variants: {
			overflow: { wrap: 'items-center', scroll: 'items-start' },
		},
	},
);

const codeVariants = cva('min-w-0 flex-1 font-mono text-sm text-foreground', {
	variants: {
		overflow: { wrap: 'break-all', scroll: 'overflow-x-auto' },
	},
});

type CodeBlockProps = {
	code: string;
	copyLabel?: string;
	showCopyLabel?: boolean;
	className?: string;
} & (
	| { overflow?: 'wrap'; label?: never }
	// A scrolling block is a named region in the Tab order, so the keyboard can scroll it.
	| { overflow: 'scroll'; label: string }
);

export function CodeBlock({
	code,
	copyLabel,
	showCopyLabel = false,
	overflow = 'wrap',
	label,
	className,
}: CodeBlockProps): JSX.Element {
	const codeRef = useRef<HTMLElement>(null);

	return (
		<div className={cn(boxVariants({ overflow }), className)}>
			{overflow === 'scroll' ? (
				<pre
					role="region"
					aria-label={label}
					tabIndex={0}
					className={codeVariants({ overflow })}
				>
					<code ref={codeRef}>{code}</code>
				</pre>
			) : (
				<code ref={codeRef} className={codeVariants({ overflow })}>
					{code}
				</code>
			)}
			{copyLabel ? (
				<CopyButton
					value={code}
					targetRef={codeRef}
					label={copyLabel}
					showLabel={showCopyLabel}
				/>
			) : null}
		</div>
	);
}
