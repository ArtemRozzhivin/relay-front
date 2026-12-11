'use client';

import type { JSX } from 'react';

import { SIGN_OUT_PENDING_LABEL, useSignOut } from '@/features/sign-out';

import { StatusAnnouncer } from '@/shared/ui';

export function SignOutAnnouncer(): JSX.Element {
	const { isSigningOut } = useSignOut();

	return (
		<StatusAnnouncer message={isSigningOut ? SIGN_OUT_PENDING_LABEL : ''} />
	);
}
