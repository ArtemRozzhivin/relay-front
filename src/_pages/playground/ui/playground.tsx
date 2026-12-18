import type { JSX } from 'react';

import { SubmitTestJob } from '@/features/submit-test-job';

import { H2, PageShell, Text } from '@/shared/ui';

const SHARED_QUEUE_HEADING_ID = 'playground-shared-queue-heading';

export function PlaygroundPage(): JSX.Element {
	return (
		<PageShell
			title="Playground"
			description="Start test jobs to watch retries, progress and cancelling. Relay accepts up to 60 job requests a minute from your account, resends and refused ones included."
		>
			<section
				aria-labelledby={SHARED_QUEUE_HEADING_ID}
				className="flex flex-col gap-1 rounded-lg border border-border bg-muted p-4"
			>
				<H2 id={SHARED_QUEUE_HEADING_ID}>
					Test jobs share the queue with real work
				</H2>
				<Text>
					Mock jobs and charges wait in the same queue, for the same workers, as
					imports, image batches and pipeline summaries. While a long test job
					runs it holds a worker, so real work may start later.
				</Text>
			</section>
			<SubmitTestJob />
		</PageShell>
	);
}
