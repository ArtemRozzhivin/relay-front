'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';
import dynamic from 'next/dynamic';

import { selectSessionStatus } from '@/entities/session';

import { PageLoading } from '@/shared/ui';

import { NotFoundContent } from './not-found-content';

// The root not-found ships with every route, the sign-in pages' first load too: the shell comes only when a 404 needs it.
const AppShell = dynamic(
	() => import('@/widgets/app-shell').then((loaded) => loaded.AppShell),
	{ ssr: false, loading: () => <PageLoading className="min-h-screen" /> },
);

export function NotFoundPage(): JSX.Element {
	const isSignedIn = useSelector(selectSessionStatus) === 'signed-in';
	const page = <NotFoundContent />;
	// Only the root not-found answers 404, and it renders outside the dashboard layout: the shell comes from here.
	return isSignedIn ? <AppShell>{page}</AppShell> : page;
}
