import type { JSX } from 'react';

import { Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';

type StatusExplainerProps = {
	failed: boolean;
	pending: boolean;
};

export function StatusExplainer({
	failed,
	pending,
}: StatusExplainerProps): JSX.Element | null {
	if (!failed && !pending) return null;

	return (
		<div className="flex flex-col gap-2">
			{failed ? (
				<Text size="sm" variant="secondary">
					{PRODUCTS_COPY.failedExplainer}
				</Text>
			) : null}
			{pending ? (
				<>
					<Text size="sm" variant="secondary">
						{PRODUCTS_COPY.pendingExplainer}
					</Text>
					<Text size="sm" variant="secondary">
						{PRODUCTS_COPY.pendingPhotoExplainer}
					</Text>
				</>
			) : null}
		</div>
	);
}
