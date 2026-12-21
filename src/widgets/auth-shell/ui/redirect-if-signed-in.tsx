'use client';

import { type ReactNode, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import { useQueryState } from 'nuqs';

import { selectSessionStatus, useStartupSettled } from '@/entities/session';

import { RETURN_PATH_PARAM, safeReturnPath } from '@/shared/lib';

import { AuthFormLoading } from './auth-form-loading';

export type RedirectIfSignedInProps = { children: ReactNode };

export function RedirectIfSignedIn({
	children,
}: RedirectIfSignedInProps): ReactNode {
	const settled = useStartupSettled();
	const status = useSelector(selectSessionStatus);
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const router = useRouter();
	const signedIn = settled && status === 'signed-in';

	useEffect(() => {
		if (signedIn) router.replace(safeReturnPath(next));
	}, [signedIn, next, router]);

	if (settled && status === 'signed-out') return children;

	return <AuthFormLoading />;
}
