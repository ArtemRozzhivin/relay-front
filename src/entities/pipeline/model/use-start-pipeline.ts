'use client';

import { useCallback } from 'react';

import { getErrorMessage, getRelayError } from '@/shared/api';
import type { Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { useStartPipelineMutation } from '../api/pipeline';
import type { StartedPipeline, StartPipelineArgs } from './start-pipeline';

const NO_HANDLED_CODES: readonly string[] = [];

interface UseStartPipelineOptions {
	handledCodes?: readonly string[];
}

interface UseStartPipelineReturn {
	startPipeline: (args: StartPipelineArgs) => Promise<Result<StartedPipeline>>;
	isLoading: boolean;
}

export function useStartPipeline({
	handledCodes = NO_HANDLED_CODES,
}: UseStartPipelineOptions = {}): UseStartPipelineReturn {
	const [mutate, { isLoading }] = useStartPipelineMutation();

	const startPipeline = useCallback(
		async (args: StartPipelineArgs): Promise<Result<StartedPipeline>> => {
			try {
				return { ok: true, data: await mutate(args).unwrap() };
			} catch (caught) {
				const error = getRelayError(caught);
				if (error.kind !== 'network' && !handledCodes.includes(error.code)) {
					toast.error(getErrorMessage(caught));
				}
				return { ok: false, error };
			}
		},
		[mutate, handledCodes],
	);

	return { startPipeline, isLoading };
}
