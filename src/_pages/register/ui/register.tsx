'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { useQueryState } from 'nuqs';

import { RegisterForm } from '@/features/register';

import { ROUTING_PATH } from '@/shared/config';
import { RETURN_PATH_PARAM, withSafeReturnPath } from '@/shared/lib';
import { Card, CardContent, CardHeader, H1, Text } from '@/shared/ui';

export function RegisterPage(): JSX.Element {
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const signInHref = withSafeReturnPath(ROUTING_PATH.LOGIN, next);

	return (
		<main className="flex min-h-screen items-center justify-center px-6 py-16">
			<Card className="w-full max-w-sm">
				<CardHeader>
					<H1 className="text-2xl">Create an account</H1>
					<Text variant="secondary">for the Relay dashboard</Text>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<RegisterForm next={next} signInHref={signInHref} />
					<Text variant="secondary">
						Already have an account?{' '}
						<Link
							href={signInHref}
							className="font-medium text-primary-text underline underline-offset-4"
						>
							Sign in
						</Link>
					</Text>
				</CardContent>
			</Card>
		</main>
	);
}
