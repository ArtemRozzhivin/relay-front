'use client';

import { type JSX, type MouseEvent, type RefObject, useState } from 'react';

import type { Product } from '@/entities/product';

import { Button } from '@/shared/ui';

import { PROCESS_PRODUCTS_COPY as COPY } from '../config';
import { planSend, type SendPlan } from '../lib';
import type { UseProcessProductsReturn } from '../model';
import { EnrichConfirm } from './enrich-confirm';

type ProductActionsProps = {
	selected: readonly Product[];
	process: UseProcessProductsReturn;
	returnFocusTo?: RefObject<HTMLElement | null>;
};

export function ProductActions({
	selected,
	process,
	returnFocusTo,
}: ProductActionsProps): JSX.Element {
	const { sending, isBlocked, send } = process;
	const [isConfirming, setIsConfirming] = useState(false);

	// A fast answer can end the run between the two clicks of a double click.
	const isIgnored = (event: MouseEvent): boolean =>
		isBlocked || event.detail > 1;

	const confirm = (plan: SendPlan): void => {
		setIsConfirming(false);
		void send(plan);
	};

	// aria-disabled rather than disabled: a button that keeps focus while its batches go out.
	return (
		<>
			<Button
				type="button"
				size="sm"
				aria-haspopup="dialog"
				aria-disabled={isBlocked}
				aria-busy={sending === 'enrich'}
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
				aria-disabled={isBlocked}
				aria-busy={sending === 'images'}
				onClick={(event) => {
					if (!isIgnored(event)) void send(planSend('images', selected, null));
				}}
			>
				{COPY.images}
			</Button>
			<EnrichConfirm
				open={isConfirming}
				selected={selected}
				returnFocusTo={returnFocusTo}
				onClose={() => setIsConfirming(false)}
				onConfirm={confirm}
			/>
		</>
	);
}
