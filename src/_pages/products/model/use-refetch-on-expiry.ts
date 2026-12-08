'use client';

import { useCallback, useRef } from 'react';

// Signed links of one fetch expire together, so dozens of thumbnails report at once.
export function useRefetchOnExpiry(
	refetch: () => PromiseLike<unknown>,
): () => void {
	const refetching = useRef(false);

	return useCallback(() => {
		if (refetching.current) return;
		refetching.current = true;

		const settled = (): void => {
			refetching.current = false;
		};
		new Promise((resolve) => resolve(refetch())).then(settled, settled);
	}, [refetch]);
}
