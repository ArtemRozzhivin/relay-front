'use client';

import type { JSX } from 'react';

import { Notice } from '@/shared/ui';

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
		<Notice role="alert" tone="destructive" className={className}>
			{incomplete === 'cookie'
				? INCOMPLETE_SIGN_OUT_MESSAGE
				: UNREVOKED_SIGN_OUT_MESSAGE}
		</Notice>
	);
}
