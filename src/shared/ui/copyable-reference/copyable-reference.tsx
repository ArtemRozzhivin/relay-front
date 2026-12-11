'use client';

import { type JSX, useRef } from 'react';

import { cn } from '@/shared/lib';

import { CopyButton } from '../copy-button';

const REFERENCE_PREFIX = 'Reference:';
const COPY_REFERENCE_LABEL = 'Copy reference';

interface CopyableReferenceProps {
	value: string;
	// "Reference:" before the value, where nothing else names it.
	withPrefix?: boolean;
	className?: string;
}

export function CopyableReference({
	value,
	withPrefix = false,
	className,
}: CopyableReferenceProps): JSX.Element {
	const codeRef = useRef<HTMLElement>(null);

	return (
		<span
			className={cn('inline-flex max-w-full items-center gap-1', className)}
		>
			<span className="min-w-0">
				{withPrefix ? `${REFERENCE_PREFIX} ` : null}
				<code ref={codeRef} className="font-mono break-all">
					{value}
				</code>
			</span>
			<CopyButton
				value={value}
				targetRef={codeRef}
				label={COPY_REFERENCE_LABEL}
			/>
		</span>
	);
}
