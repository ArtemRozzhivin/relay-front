'use client';

import { type JSX, useId, useState } from 'react';
import { Download } from 'lucide-react';

import type { ExportProductsArgs } from '@/entities/product';

import { RATE_LIMIT_OVER_MESSAGE, rateLimitMessage } from '@/shared/config';
import { Button, StatusAnnouncer, Text } from '@/shared/ui';

import { PRODUCTS_COPY } from '../config';
import { useProductsExport } from '../model';

type ExportProductsButtonProps = {
	filters: ExportProductsArgs;
	isEmpty: boolean;
};

export function ExportProductsButton({
	filters,
	isEmpty,
}: ExportProductsButtonProps): JSX.Element {
	const { exportProducts, isExporting, waitSeconds } =
		useProductsExport(filters);
	const reasonId = useId();
	const isWaiting = waitSeconds > 0;
	const [wasWaiting, setWasWaiting] = useState(isWaiting);
	const [waitNews, setWaitNews] = useState('');

	// Read out as the wait starts and as it ends; the countdown's ticks stay silent.
	if (isWaiting !== wasWaiting) {
		setWasWaiting(isWaiting);
		setWaitNews(
			isWaiting ? rateLimitMessage(waitSeconds) : RATE_LIMIT_OVER_MESSAGE,
		);
	}

	const reason = isWaiting ? (
		<Text id={reasonId} role="timer" aria-live="off" variant="secondary">
			{rateLimitMessage(waitSeconds)}
		</Text>
	) : isEmpty ? (
		<Text id={reasonId} variant="secondary">
			{PRODUCTS_COPY.nothingToExport}
		</Text>
	) : null;

	// aria-disabled, not disabled: focus stays on it while the file comes or a wait runs.
	return (
		<div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
			{reason}
			<Button
				type="button"
				variant="outline"
				color="secondary"
				aria-disabled={isEmpty || isExporting || isWaiting}
				aria-busy={isExporting}
				aria-describedby={reason === null ? undefined : reasonId}
				onClick={() => void exportProducts()}
			>
				<Download aria-hidden="true" />
				{isExporting ? PRODUCTS_COPY.exporting : PRODUCTS_COPY.exportCsv}
			</Button>
			{/* Screen readers don't reliably re-read a focused button's new name. */}
			<StatusAnnouncer message={isExporting ? PRODUCTS_COPY.exporting : ''} />
			<StatusAnnouncer message={waitNews} />
		</div>
	);
}
