'use client';

import type { JSX } from 'react';

import { Text } from '@/shared/ui';

import { INCOMPLETE_SIGN_OUT_MESSAGE } from '../config';
import { useIncompleteSignOut } from '../model';

export function IncompleteSignOutNotice(): JSX.Element | null {
	const isIncomplete = useIncompleteSignOut();

	if (!isIncomplete) return null;

	return (
		<div
			role="alert"
			className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2"
		>
			<Text className="text-destructive-text">
				{INCOMPLETE_SIGN_OUT_MESSAGE}
			</Text>
		</div>
	);
}
