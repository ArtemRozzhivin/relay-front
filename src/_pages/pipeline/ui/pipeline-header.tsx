'use client';

import type { JSX } from 'react';
import Link from 'next/link';

import { JOB_TYPE_LABELS } from '@/entities/job';
import {
	isPipelineFinal,
	type Pipeline,
	PipelineStatusAnnouncer,
	PipelineStatusBadge,
} from '@/entities/pipeline';

import { ROUTING_PATH } from '@/shared/config';
import {
	CopyableReference,
	DateTime,
	type Fact,
	FactList,
	PageHeader,
} from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';
import { LINK_CLASS_NAME } from './link-class-name';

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
			label: JOB_TYPE_LABELS['import.csv'],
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
			value: <CopyableReference value={pipeline.correlationId} />,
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
			<PageHeader
				title={COPY.title}
				status={
					<>
						<PipelineStatusBadge status={pipeline.status} />
						<PipelineStatusAnnouncer
							key={pipeline.id}
							status={pipeline.status}
						/>
					</>
				}
			/>
			<FactList facts={headerFacts(pipeline)} />
		</header>
	);
}
