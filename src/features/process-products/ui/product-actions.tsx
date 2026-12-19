'use client';

import {
	type JSX,
	type MouseEvent,
	type RefObject,
	useId,
	useState,
} from 'react';

import type { Product } from '@/entities/product';

import { Button, Text } from '@/shared/ui';

import { PROCESS_PRODUCTS_COPY as COPY } from '../config';
import { planSend, type SendPlan } from '../lib';
import type { UseProcessProductsReturn } from '../model';
import { skusOnTheirWay, useProductBatches } from '../model/product-batches';
import { EnrichConfirm } from './enrich-confirm';

type ProductActionsProps = {
	selected: readonly Product[];
	process: UseProcessProductsReturn;
	// An import's own AI and image batches would overlap these and spend the allowance unseen.
	isImportRunning?: boolean;
	returnFocusTo?: RefObject<HTMLElement | null>;
};

export function ProductActions({
	selected,
	process,
	isImportRunning = false,
	returnFocusTo,
}: ProductActionsProps): JSX.Element {
	const { sending, isBlocked, send } = process;
	const batches = useProductBatches();
	const [isConfirming, setIsConfirming] = useState(false);
	const reasonId = useId();
	const isDisabled = isBlocked || isImportRunning;

	// A fast answer can end the run between the two clicks of a double click.
	const isIgnored = (event: MouseEvent): boolean =>
		isDisabled || event.detail > 1;

	const confirm = (plan: SendPlan): void => {
		setIsConfirming(false);
		void send(plan);
	};

	const processImages = (): void => {
		void send(
			planSend('images', selected, {
				aiProductsLeft: null,
				kept: batches.kept['image.process'],
				onTheirWay: skusOnTheirWay(batches, 'image.process'),
			}),
		);
	};

	// aria-disabled rather than disabled: a button that keeps focus while its batches go out.
	return (
		<>
			{isImportRunning ? (
				<Text id={reasonId} as="span" variant="secondary">
					{COPY.importRunning}
				</Text>
			) : null}
			<Button
				type="button"
				size="sm"
				aria-haspopup="dialog"
				aria-disabled={isDisabled}
				aria-busy={sending === 'enrich'}
				aria-describedby={isImportRunning ? reasonId : undefined}
				onClick={(event) => {
					if (!isIgnored(event)) setIsConfirming(true);
				}}
			>
				{COPY.enrich}
			</Button>
			<Button
				type="button"
				size="sm"
				variant="outline"
				aria-disabled={isDisabled}
				aria-busy={sending === 'images'}
				aria-describedby={isImportRunning ? reasonId : undefined}
				onClick={(event) => {
					if (!isIgnored(event)) processImages();
				}}
			>
				{COPY.images}
			</Button>
			<EnrichConfirm
				open={isConfirming}
				selected={selected}
				blockedReason={isImportRunning ? COPY.importRunning : null}
				returnFocusTo={returnFocusTo}
				onClose={() => setIsConfirming(false)}
				onConfirm={confirm}
			/>
		</>
	);
}
