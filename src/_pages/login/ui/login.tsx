'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import { useQueryState } from 'nuqs';

import { SignInForm } from '@/features/sign-in';
import { IncompleteSignOutNotice } from '@/features/sign-out';

import { selectSessionEndReason } from '@/entities/session';

import { ROUTING_PATH, SESSION_ENDED_MESSAGE } from '@/shared/config';
import { RETURN_PATH_PARAM, withSafeReturnPath } from '@/shared/lib';
import { Card, CardContent, CardHeader, H1, Text } from '@/shared/ui';

export function LoginPage(): JSX.Element {
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const endReason = useSelector(selectSessionEndReason);

	return (
		<main className="flex min-h-screen items-center justify-center px-6 py-16">
			<Card className="w-full max-w-sm">
				<CardHeader>
					<H1 className="text-2xl">Sign in</H1>
					<Text variant="secondary">to the Relay dashboard</Text>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<IncompleteSignOutNotice />
					{endReason === 'expired' ? (
						<div role="alert" className="rounded-lg bg-muted px-3 py-2">
							<Text>{SESSION_ENDED_MESSAGE}</Text>
						</div>
					) : null}
					<SignInForm next={next} />
					<Text variant="secondary">
						No account yet?{' '}
						<Link
							href={withSafeReturnPath(ROUTING_PATH.REGISTER, next)}
							className="font-medium text-primary-text underline underline-offset-4"
						>
							Create one
						</Link>
					</Text>
				</CardContent>
			</Card>
		</main>
	);
}
