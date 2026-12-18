'use client';

import { parseAsStringLiteral, useQueryState } from 'nuqs';

import {
	type GetPipelinesFilters,
	PIPELINE_STATUSES,
	type PipelineStatus,
} from '@/entities/pipeline';

const statusParser = parseAsStringLiteral(PIPELINE_STATUSES);

interface UsePipelinesFiltersReturn {
	filters: GetPipelinesFilters;
	hasFilters: boolean;
	setStatus: (status: PipelineStatus | null) => void;
	clearFilters: () => void;
}

export function usePipelinesFilters(): UsePipelinesFiltersReturn {
	const [status, setStatus] = useQueryState('status', statusParser);

	return {
		filters: { status: status ?? undefined },
		hasFilters: status !== null,
		setStatus: (next) => {
			void setStatus(next);
		},
		clearFilters: () => {
			void setStatus(null);
		},
	};
}
