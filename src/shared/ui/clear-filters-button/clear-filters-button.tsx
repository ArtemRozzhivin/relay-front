'use client';

import type { JSX } from 'react';

import { useFocusRescue } from '@/shared/lib/hooks';

import { Button } from '../button';

interface ClearFiltersButtonProps {
	onClick: () => void;
	label?: string;
	disabled?: boolean;
	className?: string;
}

export function ClearFiltersButton({
	onClick,
	label = 'Clear filters',
	disabled = false,
	className,
}: ClearFiltersButtonProps): JSX.Element {
	// Clearing the filters removes it: focus moves to the nearest control left, not to the body.
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<Button
			ref={rescueFocus}
			type="button"
			variant="outline"
			disabled={disabled}
			onClick={onClick}
			className={className}
		>
			{label}
		</Button>
	);
}
