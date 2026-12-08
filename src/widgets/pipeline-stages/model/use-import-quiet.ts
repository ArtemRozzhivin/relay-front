'use client';

import { useEffect, useState } from 'react';

import type { Job } from '@/entities/job';

import { IMPORT_QUIET_MS } from '@/shared/config';

type WatchedImport = Pick<Job, 'status' | 'progress' | 'attempts'>;

// Before its first progress report an import is starting, not finishing; a new attempt is activity too.
function activityOf(job: WatchedImport | null | undefined): string | null {
	if (job?.status !== 'RUNNING' || job.progress === null) return null;
	return `${job.attempts}:${job.progress.processed}`;
}

export function useImportQuiet(job: WatchedImport | null | undefined): boolean {
	const activity = activityOf(job);
	const [watch, setWatch] = useState({ activity, quiet: false });

	if (watch.activity !== activity) setWatch({ activity, quiet: false });

	useEffect(() => {
		if (activity === null) return;

		const timer = setTimeout(
			() => setWatch({ activity, quiet: true }),
			IMPORT_QUIET_MS,
		);
		return () => clearTimeout(timer);
	}, [activity]);

	return watch.activity === activity && watch.quiet;
}
