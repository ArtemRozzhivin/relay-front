import type { RootState } from '@/app/store';

import {
	DEAD_LETTERS_TAG,
	selectLoadedDeadLetterPages,
	selectLoadedJobListPages,
} from '@/entities/job';
import { selectLoadedPipelineListPages } from '@/entities/pipeline';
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
		if (typeof tag === 'string') return INVALIDATION_BATCH_MS;
		if (tag.type === DEAD_LETTERS_TAG.type && tag.id === DEAD_LETTERS_TAG.id) {
			return listWindow(selectLoadedDeadLetterPages(getState()));
		}
		if (tag.id !== LIST_TAG_ID) return INVALIDATION_BATCH_MS;
		if (tag.type === 'Job') {
			return listWindow(selectLoadedJobListPages(getState()));
		}
		if (tag.type === 'Pipeline') {
			return listWindow(selectLoadedPipelineListPages(getState()));
		}
		if (tag.type === 'Product') {
			return listWindow(selectLoadedProductPages(getState()));
		}
		return INVALIDATION_BATCH_MS;
	};
}
