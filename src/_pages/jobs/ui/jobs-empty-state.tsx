'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, EmptyState } from '@/shared/ui';

export function NoJobsYet(): JSX.Element {
	return (
		<EmptyState
			title="No jobs yet"
			description="Start an import and its jobs show up here as they run."
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>Start an import</Link>
				</Button>
			}
		/>
	);
}

type NoMatchingJobsProps = {
	onClearFilters: () => void;
};

export function NoMatchingJobs({
	onClearFilters,
}: NoMatchingJobsProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<EmptyState
			icon={SearchX}
			title="No jobs match these filters"
			description="Try another status or type, or clear the filters."
			action={
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					onClick={onClearFilters}
				>
					Clear filters
				</Button>
			}
		/>
	);
}
