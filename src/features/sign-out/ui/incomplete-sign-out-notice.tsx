'use client';

import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import {
	INCOMPLETE_SIGN_OUT_MESSAGE,
	UNREVOKED_SIGN_OUT_MESSAGE,
} from '../config';
import { useIncompleteSignOut } from '../model';

export type IncompleteSignOutNoticeProps = {
	className?: string;
};

export function IncompleteSignOutNotice({
	className,
}: IncompleteSignOutNoticeProps): JSX.Element | null {
	const incomplete = useIncompleteSignOut();

	if (incomplete === null) return null;

	return (
		<div
			role="alert"
			className={cn(
				'rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2',
				className,
			)}
		>
			<Text className="text-destructive-text">
				{incomplete === 'cookie'
					? INCOMPLETE_SIGN_OUT_MESSAGE
					: UNREVOKED_SIGN_OUT_MESSAGE}
			</Text>
		</div>
	);
}
