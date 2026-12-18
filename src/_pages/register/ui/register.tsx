'use client';

import type { JSX } from 'react';
import { useQueryState } from 'nuqs';

import { RegisterForm } from '@/features/register';

import { ROUTING_PATH } from '@/shared/config';
import { RETURN_PATH_PARAM, withSafeReturnPath } from '@/shared/lib';
import {
	Card,
	CardContent,
	CardHeader,
	H1,
	Logo,
	Text,
	TextLink,
} from '@/shared/ui';

export function RegisterPage(): JSX.Element {
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const signInHref = withSafeReturnPath(ROUTING_PATH.LOGIN, next);

	return (
		<main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 py-16">
			<Logo />
			<Card className="w-full max-w-sm">
				<CardHeader>
					<H1>Create an account</H1>
					<Text variant="secondary">for the Relay dashboard</Text>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<RegisterForm next={next} signInHref={signInHref} />
					<Text variant="secondary">
						Already have an account?{' '}
						<TextLink href={signInHref}>Sign in</TextLink>
					</Text>
				</CardContent>
			</Card>
		</main>
	);
}
