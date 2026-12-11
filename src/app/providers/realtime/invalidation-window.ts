import type { RootState } from '@/app/store';

import { selectLoadedJobListPages } from '@/entities/job';
import { selectLoadedProductPages } from '@/entities/product';

import { type InvalidationWindowFor, LIST_TAG_ID } from '@/shared/api';
import {
	INVALIDATION_BATCH_MS,
	LIST_MS_PER_LOADED_PAGE,
} from '@/shared/config';

const listWindow = (loadedPages: number): number =>
	Math.max(INVALIDATION_BATCH_MS, loadedPages * LIST_MS_PER_LOADED_PAGE);

export function invalidationWindowFor(
	getState: () => RootState,
): InvalidationWindowFor {
	return (tag) => {
		if (typeof tag === 'string' || tag.id !== LIST_TAG_ID) {
			return INVALIDATION_BATCH_MS;
		}
		if (tag.type === 'Job') {
			return listWindow(selectLoadedJobListPages(getState()));
		}
		if (tag.type === 'Product') {
			return listWindow(selectLoadedProductPages(getState()));
		}
		return INVALIDATION_BATCH_MS;
	};
}
