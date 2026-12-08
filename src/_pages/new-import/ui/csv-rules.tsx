import { type JSX, useId } from 'react';
import { Download } from 'lucide-react';

import { cn } from '@/shared/lib';
import { Button, H2, H3, Text } from '@/shared/ui';

import {
	NEW_IMPORT_COPY as COPY,
	SAMPLE_CSV_FILE_NAME,
	SAMPLE_CSV_HREF,
} from '../config';

function RuleList({ rules }: { rules: readonly string[] }): JSX.Element {
	return (
		<ul className="flex list-disc flex-col gap-2 pl-5">
			{rules.map((rule) => (
				<li key={rule}>
					<Text size="sm">{rule}</Text>
				</li>
			))}
		</ul>
	);
}

export function CsvRules({ className }: { className?: string }): JSX.Element {
	const headingId = useId();

	return (
		<section
			aria-labelledby={headingId}
			className={cn('flex flex-col gap-4', className)}
		>
			<H2 id={headingId} className="text-xl">
				{COPY.rulesTitle}
			</H2>
			<div className="flex flex-col items-start gap-2">
				<Text size="sm" variant="secondary">
					{COPY.sampleNote}
				</Text>
				<Button asChild variant="outline" color="secondary" size="sm">
					<a href={SAMPLE_CSV_HREF} download={SAMPLE_CSV_FILE_NAME}>
						<Download aria-hidden="true" />
						{COPY.downloadSample}
					</a>
				</Button>
			</div>
			<RuleList rules={COPY.rules} />
			<H3 className="text-base">{COPY.reimportTitle}</H3>
			<RuleList rules={COPY.reimport} />
		</section>
	);
}
