'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryState } from 'nuqs';

import { useAppDispatch, useAppSelector } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import { endSessionHere, refreshSession } from '@/shared/api';
import { RETURN_PATH_PARAM, safeReturnPath } from '@/shared/lib';
import { PageLoading } from '@/shared/ui';

export type RedirectIfSignedInProps = { children: ReactNode };

export function RedirectIfSignedIn({
	children,
}: RedirectIfSignedInProps): ReactNode {
	const status = useAppSelector(selectSessionStatus);
	const dispatch = useAppDispatch();
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const router = useRouter();
	// Signed in on arrival with a next: the proxy may have found no cookie, and going back would bounce here for good.
	const checkCookieFirst = useRef(status === 'signed-in');

	useEffect(() => {
		if (status !== 'signed-in') return;

		const target = safeReturnPath(next);
		if (!checkCookieFirst.current || target !== next) {
			router.replace(target);
			return;
		}

		let active = true;
		void refreshSession().then((outcome) => {
			checkCookieFirst.current = false;
			if (outcome === 'signed-out') endSessionHere(dispatch, 'expired');
			else if (active) router.replace(target);
		});
		return () => {
			active = false;
		};
	}, [status, next, router, dispatch]);

	if (status === 'signed-in') return <PageLoading className="min-h-screen" />;

	return children;
}
