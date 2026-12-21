'use client';

import type { JSX } from 'react';
import { useQueryState } from 'nuqs';

import { RegisterForm } from '@/features/register';

import { ROUTING_PATH } from '@/shared/config';
import { RETURN_PATH_PARAM, withSafeReturnPath } from '@/shared/lib';
import { H1, Text, TextLink } from '@/shared/ui';

export function RegisterPage(): JSX.Element {
	const [next] = useQueryState(RETURN_PATH_PARAM);
	const signInHref = withSafeReturnPath(ROUTING_PATH.LOGIN, next);

	return (
		<div className="flex flex-col gap-6">
			<H1>Create an account</H1>
			<RegisterForm next={next} signInHref={signInHref} />
			<Text variant="secondary">
				Already have an account? <TextLink href={signInHref}>Sign in</TextLink>
			</Text>
		</div>
	);
}
