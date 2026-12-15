'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { AppShell } from '@/widgets/app-shell';

import { selectSessionStatus } from '@/entities/session';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';
import { PageShell, TextLink } from '@/shared/ui';

export function NotFoundPage(): JSX.Element {
	const isSignedIn = useSelector(selectSessionStatus) === 'signed-in';

	const page = (
		<PageShell
			title={PAGE_TITLES.NOT_FOUND}
			description="The page you're looking for doesn't exist, or it was moved."
		>
			<TextLink href={ROUTING_PATH.HOME} className="self-start">
				Back to {PAGE_TITLES.HOME}
			</TextLink>
		</PageShell>
	);

	// Only the root not-found answers 404, and it renders outside the dashboard layout: the shell comes from here.
	return isSignedIn ? <AppShell>{page}</AppShell> : page;
}
