'use client';

import type { JSX, ReactNode, RefObject } from 'react';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, Text } from '@/shared/ui';

import { PRODUCTS_COPY, selectedCount } from '../config';
import { useSelectionBarHeight } from '../model';

type SelectionBarProps = {
	count: number;
	actions?: ReactNode;
	children?: ReactNode;
	returnFocusTo: RefObject<HTMLElement | null>;
	onClear: () => void;
};

export function SelectionBar({
	count,
	actions,
	children,
	returnFocusTo,
	onClear,
}: SelectionBarProps): JSX.Element {
	// Emptying the selection removes these controls under the focused one: the list's own box takes it.
	const rescueFocus = useFocusRescue<HTMLDivElement>('control', returnFocusTo);
	const measure = useSelectionBarHeight();

	// Sticky at the panel's foot, in the flow: once scrolled to the end, it sits under Load more
	// instead of over it.
	return (
		<div
			ref={measure}
			role="region"
			aria-label={PRODUCTS_COPY.selection}
			data-slot="selection-bar"
			className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-border bg-card px-4 py-3"
		>
			{count > 0 ? (
				<div
					ref={rescueFocus}
					className="flex flex-wrap items-center gap-x-4 gap-y-2"
				>
					<div className="flex items-center gap-2">
						<Text as="span" className="font-medium">
							{selectedCount(count)}
						</Text>
						<Button
							type="button"
							size="sm"
							variant="ghost"
							color="secondary"
							onClick={onClear}
						>
							{PRODUCTS_COPY.clearSelection}
						</Button>
					</div>
					<div className="flex flex-wrap items-center gap-2 sm:ms-auto">
						{actions}
					</div>
				</div>
			) : null}
			{children}
		</div>
	);
}
