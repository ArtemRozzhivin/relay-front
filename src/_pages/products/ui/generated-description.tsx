'use client';

import { type JSX, useRef } from 'react';
import { Sparkles } from 'lucide-react';

import { CopyButton, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

const COPY = PRODUCTS_COPY.details;

type GeneratedDescriptionProps = {
	text: string;
};

export function GeneratedDescription({
	text,
}: GeneratedDescriptionProps): JSX.Element {
	const textRef = useRef<HTMLSpanElement>(null);

	return (
		<div className="flex flex-col items-start gap-1">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<Text
					as="span"
					size="xs"
					variant="secondary"
					className="inline-flex items-center gap-1"
				>
					<Sparkles aria-hidden="true" className="size-3" />
					{COPY.generatedDescription}
				</Text>
				<CopyButton
					value={text}
					targetRef={textRef}
					label={COPY.copyDescription}
					showLabel
				/>
			</div>
			<Text as="span" className="font-normal whitespace-pre-line">
				<span ref={textRef}>{text}</span>
			</Text>
		</div>
	);
}
