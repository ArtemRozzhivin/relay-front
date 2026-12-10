'use client';

import { type JSX, useRef } from 'react';
import Link from 'next/link';

import { type Fact, FactList } from '@/entities/job';
import {
	isPipelineFinal,
	type Pipeline,
	PipelineStatusAnnouncer,
	PipelineStatusBadge,
} from '@/entities/pipeline';

import { ROUTING_PATH } from '@/shared/config';
import { formatDateTime } from '@/shared/lib';
import { CopyButton, H1 } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';
import { LINK_CLASS_NAME } from './link-class-name';

function DateTime({ iso }: { iso: string }): JSX.Element {
	return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}

function ReferenceValue({ value }: { value: string }): JSX.Element {
	const ref = useRef<HTMLElement>(null);

	return (
		<span className="inline-flex max-w-full items-center gap-1">
			<code ref={ref} className="font-mono break-all">
				{value}
			</code>
			<CopyButton value={value} targetRef={ref} label={COPY.copyReference} />
		</span>
	);
}

function headerFacts(pipeline: Pipeline): Fact[] {
	const facts: Fact[] = [
		{
			key: 'createdAt',
			label: COPY.created,
			value: <DateTime iso={pipeline.createdAt} />,
		},
	];

	if (isPipelineFinal(pipeline.status) && pipeline.finishedAt !== null) {
		facts.push({
			key: 'finishedAt',
			label: COPY.finished,
			value: <DateTime iso={pipeline.finishedAt} />,
		});
	}

	facts.push(
		{
			key: 'importJob',
			label: COPY.importJob,
			value: (
				<Link
					href={ROUTING_PATH.JOB_DETAILS(pipeline.importJobId)}
					className={LINK_CLASS_NAME}
				>
					{COPY.viewImportJob}
				</Link>
			),
		},
		{
			key: 'reference',
			label: COPY.reference,
			value: <ReferenceValue value={pipeline.correlationId} />,
			wide: true,
		},
	);

	return facts;
}

type PipelineHeaderProps = {
	pipeline: Pipeline;
};

export function PipelineHeader({ pipeline }: PipelineHeaderProps): JSX.Element {
	return (
		<header className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<H1 className="text-3xl">{COPY.title}</H1>
				<PipelineStatusBadge status={pipeline.status} />
				<PipelineStatusAnnouncer key={pipeline.id} status={pipeline.status} />
			</div>
			<FactList facts={headerFacts(pipeline)} />
		</header>
	);
}
