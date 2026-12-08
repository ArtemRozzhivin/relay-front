'use client';

import { type JSX, useRef } from 'react';

import { CopyButton } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';

type ReferenceValueProps = {
	value: string;
};

export function ReferenceValue({ value }: ReferenceValueProps): JSX.Element {
	const ref = useRef<HTMLElement>(null);

	return (
		<span className="inline-flex max-w-full items-center gap-1">
			<code ref={ref} className="font-mono break-all">
				{value}
			</code>
			<CopyButton
				value={value}
				targetRef={ref}
				label={JOB_DETAILS_COPY.copyReference}
			/>
		</span>
	);
}
