'use client';

import type { JSX, ReactNode, RefObject } from 'react';

import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, Text } from '@/shared/ui';

import { PRODUCTS_COPY, selectedCount } from '../config';

type SelectionBarProps = {
	count: number;
	actions?: ReactNode;
	children?: ReactNode;
	returnFocusTo: RefObject<HTMLElement | null>;
	onClear: () => void;
	className?: string;
};

export function SelectionBar({
	count,
	actions,
	children,
	returnFocusTo,
	onClear,
	className,
}: SelectionBarProps): JSX.Element {
	// Emptying the selection removes the bar under the focused button: the list's own box takes it.
	const rescueFocus = useFocusRescue<HTMLDivElement>('control', returnFocusTo);

	return (
		<div
			ref={rescueFocus}
			role="region"
			aria-label={PRODUCTS_COPY.selection}
			className={cn('flex flex-col gap-2', className)}
		>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Text as="span" className="font-medium">
					{selectedCount(count)}
				</Text>
				<div className="flex flex-wrap items-center gap-2">
					{actions}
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
			</div>
			{children}
		</div>
	);
}
