'use client';

import { Fragment, type ReactNode, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus, selectViewer } from '@/entities/session';

import { ROUTING_PATH } from '@/shared/config';
import { withReturnPath } from '@/shared/lib';
import { PageLoading } from '@/shared/ui';

export type RequireSessionProps = { children: ReactNode };

export function RequireSession({ children }: RequireSessionProps): ReactNode {
	const status = useAppSelector(selectSessionStatus);
	const viewerId = useAppSelector(selectViewer)?.id;
	const router = useRouter();

	useEffect(() => {
		if (status !== 'signed-out') return;

		const { pathname, search } = window.location;
		router.replace(withReturnPath(ROUTING_PATH.LOGIN, pathname + search));
	}, [status, router]);

	if (status !== 'signed-in') return <PageLoading className="min-h-screen" />;

	// Another account's token can arrive without a sign-out: its pages start over, keeping nothing of the last account's.
	return <Fragment key={viewerId}>{children}</Fragment>;
}
