'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';
import { useQueryState } from 'nuqs';

import { SignInForm } from '@/features/sign-in';
import { IncompleteSignOutNotice } from '@/features/sign-out';

import { selectSessionEndReason } from '@/entities/session';

import { ROUTING_PATH, SESSION_ENDED_MESSAGE } from '@/shared/config';
import { RETURN_PATH_PARAM, withSafeReturnPath } from '@/shared/lib';
import { H1, Notice, Text, TextLink } from '@/shared/ui';

export function LoginPage(): JSX.Element {
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const endReason = useSelector(selectSessionEndReason);

	return (
		<div className="flex flex-col gap-6">
			<H1>Sign in</H1>
			<IncompleteSignOutNotice />
			{endReason === 'expired' ? (
				<Notice role="alert">{SESSION_ENDED_MESSAGE}</Notice>
			) : null}
			<SignInForm next={next} />
			<Text variant="secondary">
				No account yet?{' '}
				<TextLink href={withSafeReturnPath(ROUTING_PATH.REGISTER, next)}>
					Create one
				</TextLink>
			</Text>
		</div>
	);
}
