'use client';

import type { JSX, ReactNode } from 'react';
import { useSelector } from 'react-redux';

import { SignOutButton } from '@/features/sign-out';

import { ROLE_LABELS, selectViewer } from '@/entities/session';

import { formatDate } from '@/shared/lib';
import { Container, H1, H2, Text } from '@/shared/ui';

const DETAILS_HEADING_ID = 'account-details';
const SIGN_OUT_HEADING_ID = 'account-sign-out';

type DetailProps = {
	term: string;
	children: ReactNode;
};

function Detail({ term, children }: DetailProps): JSX.Element {
	return (
		<div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
			<dt className="sm:w-40 sm:shrink-0">
				<Text as="span" variant="secondary">
					{term}
				</Text>
			</dt>
			<dd className="min-w-0">
				<Text as="span" className="font-medium break-all">
					{children}
				</Text>
			</dd>
		</div>
	);
}

export function AccountPage(): JSX.Element | null {
	const viewer = useSelector(selectViewer);

	if (!viewer) return null;

	return (
		<main className="py-10">
			<Container className="flex flex-col gap-8">
				<H1 className="text-3xl">Account</H1>
				<section
					aria-labelledby={DETAILS_HEADING_ID}
					className="flex flex-col gap-3"
				>
					<H2 id={DETAILS_HEADING_ID} className="text-xl">
						Your details
					</H2>
					<dl className="flex flex-col gap-3">
						<Detail term="Email">{viewer.email}</Detail>
						<Detail term="Role">{ROLE_LABELS[viewer.role]}</Detail>
						{viewer.createdAt ? (
							<Detail term="Member since">
								<time dateTime={viewer.createdAt}>
									{formatDate(viewer.createdAt)}
								</time>
							</Detail>
						) : null}
					</dl>
					<Text variant="secondary">
						A change to your role shows here after your session next renews
						(within 15 minutes) or the next time you sign in.
					</Text>
				</section>
				<section
					aria-labelledby={SIGN_OUT_HEADING_ID}
					className="flex flex-col gap-3"
				>
					<H2 id={SIGN_OUT_HEADING_ID} className="text-xl">
						Sign out
					</H2>
					<SignOutButton />
				</section>
			</Container>
		</main>
	);
}
