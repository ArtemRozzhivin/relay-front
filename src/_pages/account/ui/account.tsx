'use client';

import type { JSX, ReactNode } from 'react';
import { useSelector } from 'react-redux';

import { SignOutButton } from '@/features/sign-out';

import {
	ROLE_LABELS,
	selectViewer,
	type Viewer,
	ViewerAvatar,
} from '@/entities/session';

import { formatDate } from '@/shared/lib';
import { type Fact, FactList, H2, PageShell, Panel, Text } from '@/shared/ui';

const DETAILS_HEADING_ID = 'account-details';
const SIGN_OUT_HEADING_ID = 'account-sign-out';

function accountFacts(viewer: Viewer): Fact[] {
	const facts: Fact[] = [
		{ key: 'email', label: 'Email', value: viewer.email },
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

interface SettingsRowProps {
	headingId: string;
	title: string;
	help: string;
	children: ReactNode;
}

function SettingsRow({
	headingId,
	title,
	help,
	children,
}: SettingsRowProps): JSX.Element {
	return (
		<section
			aria-labelledby={headingId}
			className="flex flex-col gap-4 p-5 md:flex-row md:gap-8"
		>
			<div className="flex flex-col gap-1 md:w-56 md:shrink-0">
				<H2 id={headingId}>{title}</H2>
				<Text size="xs" variant="secondary">
					{help}
				</Text>
			</div>
			<div className="min-w-0 flex-1">{children}</div>
		</section>
	);
}

export function AccountPage(): JSX.Element | null {
	const viewer = useSelector(selectViewer);

	if (!viewer) return null;

	return (
		<PageShell
			title="Account"
			description="The account you’re signed in with."
			className="max-w-4xl"
		>
			<Panel className="divide-y divide-border">
				<SettingsRow
					headingId={DETAILS_HEADING_ID}
					title="Your details"
					help="A new role shows here within 15 minutes, or the next time you sign in."
				>
					<div className="flex items-start gap-4">
						<ViewerAvatar email={viewer.email} size="md" />
						<FactList
							facts={accountFacts(viewer)}
							columns="wide-first"
							className="min-w-0 flex-1"
						/>
					</div>
				</SettingsRow>
				<SettingsRow
					headingId={SIGN_OUT_HEADING_ID}
					title="Sign out"
					help="Use it after signing in on a shared computer, or if you lose a device."
				>
					<SignOutButton />
				</SettingsRow>
			</Panel>
		</PageShell>
	);
}
