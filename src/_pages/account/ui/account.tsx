'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { SignOutButton } from '@/features/sign-out';

import { ROLE_LABELS, selectViewer, type Viewer } from '@/entities/session';

import { formatDate } from '@/shared/lib';
import { Container, type Fact, FactList, H1, H2, Text } from '@/shared/ui';

const DETAILS_HEADING_ID = 'account-details';
const SIGN_OUT_HEADING_ID = 'account-sign-out';

function accountFacts(viewer: Viewer): Fact[] {
	const facts: Fact[] = [
		{ key: 'email', label: 'Email', value: viewer.email, wide: true },
		{ key: 'role', label: 'Role', value: ROLE_LABELS[viewer.role] },
	];
	if (viewer.createdAt) {
		facts.push({
			key: 'member-since',
			label: 'Member since',
			value: (
				<time dateTime={viewer.createdAt}>{formatDate(viewer.createdAt)}</time>
			),
		});
	}
	return facts;
}

export function AccountPage(): JSX.Element | null {
	const viewer = useSelector(selectViewer);

	if (!viewer) return null;

	return (
		<main className="py-10">
			<Container className="flex flex-col gap-8">
				<H1>Account</H1>
				<section
					aria-labelledby={DETAILS_HEADING_ID}
					className="flex flex-col gap-3"
				>
					<H2 id={DETAILS_HEADING_ID}>Your details</H2>
					<FactList facts={accountFacts(viewer)} />
					<Text variant="secondary">
						A change to your role shows here after your session next renews
						(within 15 minutes) or the next time you sign in.
					</Text>
				</section>
				<section
					aria-labelledby={SIGN_OUT_HEADING_ID}
					className="flex flex-col gap-3"
				>
					<H2 id={SIGN_OUT_HEADING_ID}>Sign out</H2>
					<SignOutButton />
				</section>
			</Container>
		</main>
	);
}
