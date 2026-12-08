'use client';

import { type JSX, useRef } from 'react';
import Link from 'next/link';

import {
	isPipelineFinal,
	type Pipeline,
	PipelineStatusBadge,
} from '@/entities/pipeline';

import { ROUTING_PATH } from '@/shared/config';
import { CopyButton, H1 } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';
import { DateTime, Fact, LINK_CLASS_NAME } from './fact';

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

type PipelineHeaderProps = {
	pipeline: Pipeline;
};

export function PipelineHeader({ pipeline }: PipelineHeaderProps): JSX.Element {
	const finishedAt = isPipelineFinal(pipeline.status)
		? pipeline.finishedAt
		: null;

	return (
		<header className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center gap-3">
				<H1 className="text-3xl">{COPY.title}</H1>
				<PipelineStatusBadge status={pipeline.status} />
			</div>
			<dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
				<Fact label={COPY.created}>
					<DateTime iso={pipeline.createdAt} />
				</Fact>
				{finishedAt === null ? null : (
					<Fact label={COPY.finished}>
						<DateTime iso={finishedAt} />
					</Fact>
				)}
				<Fact label={COPY.importJob}>
					<Link
						href={ROUTING_PATH.JOB_DETAILS(pipeline.importJobId)}
						className={LINK_CLASS_NAME}
					>
						{COPY.viewImportJob}
					</Link>
				</Fact>
				<Fact label={COPY.reference} className="col-span-full">
					<ReferenceValue value={pipeline.correlationId} />
				</Fact>
			</dl>
		</header>
	);
}
