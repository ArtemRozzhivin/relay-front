'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { SignOutButton } from '@/features/sign-out';

import { ROLE_LABELS, selectViewer, type Viewer } from '@/entities/session';

import { formatDate } from '@/shared/lib';
import { type Fact, FactList, PageShell, SectionCard, Text } from '@/shared/ui';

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
		<PageShell
			title="Account"
			description="The account you’re signed in with."
			className="max-w-3xl"
		>
			<SectionCard headingId={DETAILS_HEADING_ID} title="Your details">
				<FactList facts={accountFacts(viewer)} />
				<Text size="sm" variant="secondary">
					A change to your role shows here after your session next renews
					(within 15 minutes) or the next time you sign in.
				</Text>
			</SectionCard>
			<SectionCard headingId={SIGN_OUT_HEADING_ID} title="Sign out">
				<SignOutButton />
			</SectionCard>
		</PageShell>
	);
}
