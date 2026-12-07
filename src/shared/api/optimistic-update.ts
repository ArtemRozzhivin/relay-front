import {
	createOptimisticUpdate,
	type OptimisticUpdateQueryData,
} from '@/shared/lib';

import { api } from './api';

interface PatchSpec<TData, TArg> {
	endpointName: string;
	queryArg?: unknown;
	updater: (draft: TData, arg: TArg) => void;
}

interface OptimisticUpdateOptions<TArg> {
	onRollback?: (arg: TArg, error: unknown) => void;
}

/** Mutations aren't serialized: a late rollback can undo a newer patch, so debounce input-driven ones. */
export function optimisticUpdate<TData, TArg>(
	patchOrPatches: PatchSpec<TData, TArg> | PatchSpec<TData, TArg>[],
	options?: OptimisticUpdateOptions<TArg>,
) {
	const patches = Array.isArray(patchOrPatches)
		? patchOrPatches
		: [patchOrPatches];

	return createOptimisticUpdate<TData, TArg>({
		updateQueryData: api.util
			.updateQueryData as OptimisticUpdateQueryData<TData>,
		patches: patches.map(({ endpointName, queryArg, updater }) => ({
			endpointName,
			queryArg,
			updater,
		})),
		onRollback: options?.onRollback,
	});
}
