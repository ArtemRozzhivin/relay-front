import { type JSX, type ReactNode, useId } from 'react';
import { ChevronRight, Download } from 'lucide-react';

import {
	OPTIONAL_CSV_COLUMNS,
	REQUIRED_CSV_COLUMNS,
} from '@/features/start-import';

import { Button, H3, Panel, PanelBody, PanelHeader, Text } from '@/shared/ui';

import {
	NEW_IMPORT_COPY as COPY,
	SAMPLE_CSV_FILE_NAME,
	SAMPLE_CSV_HREF,
} from '../config';
import { RuleList } from './rule-list';

function ColumnName({ children }: { children: string }): JSX.Element {
	return (
		<Text as="span" size="xs" className="rounded-sm bg-muted px-1.5 py-0.5">
			<code className="font-mono">{children}</code>
		</Text>
	);
}

function RuleFact({
	term,
	children,
}: {
	term: ReactNode;
	children: ReactNode;
}): JSX.Element {
	return (
		<div className="flex items-baseline gap-3">
			<dt className="w-20 shrink-0">
				<Text as="span" size="xs" variant="secondary">
					{term}
				</Text>
			</dt>
			<dd className="flex min-w-0 flex-wrap gap-1">{children}</dd>
		</div>
	);
}

export function CsvRules({ className }: { className?: string }): JSX.Element {
	const headingId = useId();

	return (
		<Panel as="section" aria-labelledby={headingId} className={className}>
			<PanelHeader headingId={headingId} title={COPY.rulesTitle} />
			<PanelBody className="gap-5">
				<div className="flex flex-col gap-2">
					<H3>{COPY.columnsTitle}</H3>
					<dl className="flex flex-col gap-2">
						<RuleFact term={COPY.requiredColumns}>
							{REQUIRED_CSV_COLUMNS.map((column) => (
								<ColumnName key={column}>{column}</ColumnName>
							))}
						</RuleFact>
						<RuleFact term={COPY.optionalColumns}>
							{OPTIONAL_CSV_COLUMNS.map((column) => (
								<ColumnName key={column}>{column}</ColumnName>
							))}
						</RuleFact>
					</dl>
					<Text size="xs" variant="secondary">
						{COPY.columnsNote}
					</Text>
				</div>
				<div className="flex flex-col gap-2">
					<H3>{COPY.formatsTitle}</H3>
					<dl className="flex flex-col gap-2">
						{COPY.formats.map(({ column, rule }) => (
							<RuleFact key={column} term={<ColumnName>{column}</ColumnName>}>
								<Text as="span" size="xs">
									{rule}
								</Text>
							</RuleFact>
						))}
					</dl>
				</div>
				<div className="flex flex-col items-start gap-2">
					<Text size="xs" variant="secondary">
						{COPY.sampleNote}
					</Text>
					<Button asChild variant="outline" color="secondary" size="sm">
						<a href={SAMPLE_CSV_HREF} download={SAMPLE_CSV_FILE_NAME}>
							<Download aria-hidden="true" />
							{COPY.downloadSample}
						</a>
					</Button>
				</div>
			</PanelBody>
			<details className="group border-t border-border">
				<summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-body-sm font-medium hover:bg-muted/60 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
					<ChevronRight
						aria-hidden
						className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
					/>
					{COPY.rulesDisclosure}
				</summary>
				<div className="px-4 pb-4">
					<RuleList rules={COPY.rules} />
				</div>
			</details>
		</Panel>
	);
}
