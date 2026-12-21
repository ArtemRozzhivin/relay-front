'use client';

import {
	type JSX,
	type MouseEvent,
	type RefObject,
	useEffect,
	useId,
	useRef,
	useState,
} from 'react';

import type { Product } from '@/entities/product';

import { Button, Text, TextLink } from '@/shared/ui';

import {
	PROCESS_PRODUCTS_COPY as COPY,
	PRODUCT_ACTION_LIMITS,
} from '../config';
import { planSend, type SendPlan } from '../lib';
import type { UseProcessProductsReturn } from '../model';
import { getProductBatches, sendContextFor } from '../model/product-batches';
import { useSettleProductBatches } from '../model/settle-product-batches';
import type { ImportRun } from '../model/use-enrich-plan';
import { EnrichConfirm } from './enrich-confirm';

type ProductActionsProps = {
	selected: readonly Product[];
	process: UseProcessProductsReturn;
	importRun?: ImportRun;
	returnFocusTo?: RefObject<HTMLElement | null>;
};

const IMAGES = PRODUCT_ACTION_LIMITS.images.type;

export function ProductActions({
	selected,
	process,
	importRun,
	returnFocusTo,
}: ProductActionsProps): JSX.Element {
	const { sending, isBlocked, send } = process;
	const settle = useSettleProductBatches();
	const [isConfirming, setIsConfirming] = useState(false);
	// Mounted from the first press on: ticking a box alone mustn't read billing.
	const [hasConfirmed, setHasConfirmed] = useState(false);
	const reasonId = useId();
	const isImportRunning = importRun?.status === 'running';
	const isDisabled =
		isBlocked || (importRun !== undefined && importRun.status !== 'none');
	const latestSelected = useRef(selected);

	useEffect(() => {
		latestSelected.current = selected;
	});

	// A fast answer can end the run between the two clicks of a double click.
	const isIgnored = (event: MouseEvent): boolean =>
		isDisabled || event.detail > 1;

	const confirm = (plan: SendPlan): void => {
		setIsConfirming(false);
		void send('enrich', () => plan);
	};

	const processImages = (): void => {
		void send('images', async () => {
			if (getProductBatches().kept[IMAGES].length > 0) await settle([IMAGES]);
			// The selection as it is now: a refetch during the wait may have taken a product out.
			return planSend(
				'images',
				latestSelected.current,
				sendContextFor(getProductBatches(), 'images', null),
			);
		});
	};

	// aria-disabled rather than disabled: a button that keeps focus while its batches go out.
	return (
		<>
			{isImportRunning ? (
				<Text id={reasonId} as="span" variant="secondary">
					{COPY.importRunning}
					{importRun.href === null ? null : (
						<>
							{' '}
							<TextLink href={importRun.href}>{COPY.seeImport}</TextLink>
						</>
					)}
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
					if (isIgnored(event)) return;
					// An import started since the page read it would overlap what this sends.
					void importRun?.refresh();
					setHasConfirmed(true);
					setIsConfirming(true);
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
			{hasConfirmed ? (
				<EnrichConfirm
					open={isConfirming}
					selected={selected}
					importStatus={importRun?.status ?? 'none'}
					returnFocusTo={returnFocusTo}
					onClose={() => setIsConfirming(false)}
					onConfirm={confirm}
				/>
			) : null}
		</>
	);
}
