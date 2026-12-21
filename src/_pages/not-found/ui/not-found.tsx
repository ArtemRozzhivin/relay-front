'use client';

import type { JSX, ReactNode } from 'react';
import { useSelector } from 'react-redux';
import dynamic from 'next/dynamic';

import { selectSessionStatus } from '@/entities/session';

import { PageLoading } from '@/shared/ui';

import { NotFoundContent } from './not-found-content';

function WithoutShell({ children }: { children: ReactNode }): ReactNode {
	return children;
}

// The root not-found ships with every route, the sign-in pages' first load too: the shell comes only when a 404 needs it.
const AppShell = dynamic(
	() =>
		import('@/widgets/app-shell').then(
			(loaded) => loaded.AppShell,
			// A rejected load would reach the app's crash page, and React.lazy keeps the rejection for every later 404.
			() => WithoutShell,
		),
	{ ssr: false, loading: () => <PageLoading className="min-h-screen" /> },
);

export function NotFoundPage(): JSX.Element {
	const isSignedIn = useSelector(selectSessionStatus) === 'signed-in';
	const page = <NotFoundContent />;
	// Only the root not-found answers 404, and it renders outside the dashboard layout: the shell comes from here.
	return isSignedIn ? <AppShell>{page}</AppShell> : page;
}
