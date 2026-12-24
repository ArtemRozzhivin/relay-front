import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import { api } from './api';
import type { InvalidationTag } from './realtime';

type ApiState = Parameters<typeof api.util.selectInvalidatedBy>[0];

type SubscriptionCounts = {
	getSubscriptionCount: (queryCacheKey: string) => number;
};

// True when invalidating the tag would refetch a query rather than drop it.
export const isTagSubscribed =
	(
		tag: InvalidationTag,
	): ThunkAction<boolean, ApiState, unknown, UnknownAction> =>
	(dispatch, getState) => {
		// RTK keeps subscriptions out of the store state; its own hooks read them through this action.
		const subscriptions = dispatch(
			api.internalActions.internal_getRTKQSubscriptions(),
		) as unknown as SubscriptionCounts;
		return api.util
			.selectInvalidatedBy(getState(), [tag])
			.some(
				({ queryCacheKey }) =>
					subscriptions.getSubscriptionCount(queryCacheKey) > 0,
			);
	};
