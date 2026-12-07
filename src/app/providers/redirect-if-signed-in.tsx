'use client';

import { type ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryState } from 'nuqs';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import { safeReturnPath } from '@/shared/lib';
import { PageLoading } from '@/shared/ui';

export type RedirectIfSignedInProps = { children: ReactNode };

export function RedirectIfSignedIn({
	children,
}: RedirectIfSignedInProps): ReactNode {
	const status = useAppSelector(selectSessionStatus);
	const [next] = useQueryState('next');
	const router = useRouter();

	useEffect(() => {
		if (status === 'signed-in') router.replace(safeReturnPath(next));
	}, [status, next, router]);

	if (status === 'signed-in') return <PageLoading className="min-h-screen" />;

	return children;
}
