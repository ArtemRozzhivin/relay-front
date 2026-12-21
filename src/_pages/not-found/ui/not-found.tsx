'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { AppShell } from '@/widgets/app-shell';

import { selectSessionStatus } from '@/entities/session';

import { NotFoundContent } from './not-found-content';

export function NotFoundPage(): JSX.Element {
	const isSignedIn = useSelector(selectSessionStatus) === 'signed-in';

	const page = <NotFoundContent />;

	// Only the root not-found answers 404, and it renders outside the dashboard layout: the shell comes from here.
	return isSignedIn ? <AppShell>{page}</AppShell> : page;
}
