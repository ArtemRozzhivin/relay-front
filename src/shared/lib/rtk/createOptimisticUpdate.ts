/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

type PatchResult = { undo: () => void };

// Cast updateQueryData to this: the base api has no endpoint map, so it types endpointName as never.
export type OptimisticUpdateQueryData<TData> = (
	endpointName: string,
	arg: any,
	updater: (draft: TData) => void,
) => any;

interface OptimisticConfig<TData, TArg> {
	updateQueryData: OptimisticUpdateQueryData<TData>;

	patches: Array<{
		endpointName: string;
		queryArg: unknown;
		updater: (draft: TData, mutationArg: TArg) => void;
	}>;

	onRollback?: (arg: TArg, error: unknown) => void;
}

/** Pass the base api's util.updateQueryData: an injectEndpoints result read inside its own call throws (TDZ). */
export function createOptimisticUpdate<TData, TArg>(
	config: OptimisticConfig<TData, TArg>,
) {
	return async (
		arg: TArg,
		{
			dispatch,
			queryFulfilled,
		}: {
			dispatch: ThunkDispatch<unknown, unknown, UnknownAction>;
			queryFulfilled: Promise<{ data: unknown }>;
		},
	) => {
		const patchResults: PatchResult[] = config.patches.map(
			({ endpointName, queryArg, updater }) =>
				dispatch(
					config.updateQueryData(endpointName, queryArg, (draft: TData) =>
						updater(draft, arg),
					),
				),
		);

		try {
			await queryFulfilled;
		} catch (error) {
			patchResults.forEach((p) => p.undo());
			config.onRollback?.(arg, error);
		}
	};
}
