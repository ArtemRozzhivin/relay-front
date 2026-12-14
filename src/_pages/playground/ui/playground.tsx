import type { JSX } from 'react';

import { SubmitTestJob } from '@/features/submit-test-job';

import { Container, H1, H2, Text } from '@/shared/ui';

const SHARED_QUEUE_HEADING_ID = 'playground-shared-queue-heading';

export function PlaygroundPage(): JSX.Element {
	return (
		<main className="py-16">
			<Container className="flex flex-col gap-8">
				<div className="flex flex-col gap-2">
					<H1>Playground</H1>
					<Text variant="secondary">
						Start test jobs to see how Relay runs work: retries, progress,
						cancelling, and requests that take effect exactly once. Relay
						accepts up to 60 job requests a minute from your account, resends
						and refused ones included.
					</Text>
				</div>
				<section
					aria-labelledby={SHARED_QUEUE_HEADING_ID}
					className="flex flex-col gap-1 rounded-lg border border-border bg-muted p-4"
				>
					<H2 id={SHARED_QUEUE_HEADING_ID} className="text-base">
						Test jobs share the queue with real work
					</H2>
					<Text>
						Mock jobs and charges wait in the same queue, for the same workers,
						as imports, image batches and pipeline summaries. While a long test
						job runs it holds a worker, so real work may start later.
					</Text>
				</section>
				<SubmitTestJob />
			</Container>
		</main>
	);
}
