import { Fragment, type JSX } from 'react';

import { SUBMIT_TEST_JOB_COPY } from '../config';
import type { TestJobOutcome } from '../model';

type SubmissionAnnouncerProps = {
	answer: TestJobOutcome | null;
	deduplicated: boolean;
};

export function SubmissionAnnouncer({
	answer,
	deduplicated,
}: SubmissionAnnouncerProps): JSX.Element {
	// Mounted with the card and emptied while a request is out, so every answer is a change in it.
	return (
		<span role="status" className="sr-only">
			{answer ? (
				<Fragment key={answer.answerId}>
					{answer.job.replayed
						? SUBMIT_TEST_JOB_COPY.replayed
						: SUBMIT_TEST_JOB_COPY.submitted}
					{deduplicated ? ` ${SUBMIT_TEST_JOB_COPY.deduplicated}` : null}
				</Fragment>
			) : null}
		</span>
	);
}
