'use client';

import { type ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import { ROUTING_PATH } from '@/shared/config';
import { PageLoading } from '@/shared/ui';

export type RequireSessionProps = { children: ReactNode };

export function RequireSession({ children }: RequireSessionProps): ReactNode {
	const status = useAppSelector(selectSessionStatus);
	const router = useRouter();

	useEffect(() => {
		if (status !== 'signed-out') return;

		const { pathname, search } = window.location;
		router.replace(
			`${ROUTING_PATH.LOGIN}?next=${encodeURIComponent(pathname + search)}`,
		);
	}, [status, router]);

	if (status !== 'signed-in') return <PageLoading className="min-h-screen" />;

	return children;
}
