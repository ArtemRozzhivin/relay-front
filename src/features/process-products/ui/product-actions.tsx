'use client';

import {
	type JSX,
	type MouseEvent,
	type RefObject,
	useId,
	useState,
} from 'react';

import type { Product } from '@/entities/product';

import { Button, Text, TextLink } from '@/shared/ui';

import { PROCESS_PRODUCTS_COPY as COPY } from '../config';
import { planSend, type SendPlan } from '../lib';
import type { UseProcessProductsReturn } from '../model';
import { getProductBatches, skusOnTheirWay } from '../model/product-batches';
import { useSettleProductBatches } from '../model/settle-product-batches';
import { EnrichConfirm } from './enrich-confirm';

// An import's own AI and image batches would overlap these and spend the allowance unseen.
export type ImportRun = {
	status: 'running' | 'loading' | 'none';
	href: string | null;
	recheck: () => void;
};

type ProductActionsProps = {
	selected: readonly Product[];
	process: UseProcessProductsReturn;
	importRun?: ImportRun;
	returnFocusTo?: RefObject<HTMLElement | null>;
};

export function ProductActions({
	selected,
	process,
	importRun,
	returnFocusTo,
}: ProductActionsProps): JSX.Element {
	const { sending, isBlocked, send } = process;
	const settle = useSettleProductBatches();
	const [isConfirming, setIsConfirming] = useState(false);
	const reasonId = useId();
	const isImportRunning = importRun?.status === 'running';
	const isDisabled =
		isBlocked || (importRun !== undefined && importRun.status !== 'none');

	// A fast answer can end the run between the two clicks of a double click.
	const isIgnored = (event: MouseEvent): boolean =>
		isDisabled || event.detail > 1;

	const confirm = (plan: SendPlan): void => {
		setIsConfirming(false);
		void send('enrich', () => plan);
	};

	const processImages = (): void => {
		void send('images', async () => {
			if (getProductBatches().kept['image.process'].length > 0) await settle();
			const batches = getProductBatches();
			return planSend('images', selected, {
				aiProductsLeft: null,
				kept: batches.kept['image.process'],
				onTheirWay: skusOnTheirWay(batches, 'image.process'),
			});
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
					importRun?.recheck();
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
