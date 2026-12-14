'use client';

import { type JSX, useId } from 'react';
import { LogOut } from 'lucide-react';

import { cn } from '@/shared/lib';
import { Button, Text } from '@/shared/ui';

import {
	SIGN_OUT_EXPLANATION,
	SIGN_OUT_LABEL,
	SIGN_OUT_PENDING_LABEL,
} from '../config';
import { useSignOut } from '../model';

export type SignOutButtonProps = {
	className?: string;
};

export function SignOutButton({ className }: SignOutButtonProps): JSX.Element {
	const { signOut, isSigningOut } = useSignOut();
	const explanationId = useId();

	return (
		<div className={cn('flex flex-col items-start gap-2', className)}>
			<Button
				type="button"
				variant="outline"
				color="destructive"
				// aria-disabled, not disabled: focus stays on it; the app shell reads out "Signing out…".
				aria-disabled={isSigningOut}
				aria-busy={isSigningOut}
				aria-describedby={explanationId}
				onClick={() => void signOut()}
			>
				<LogOut aria-hidden="true" />
				{isSigningOut ? SIGN_OUT_PENDING_LABEL : SIGN_OUT_LABEL}
			</Button>
			<Text id={explanationId} variant="secondary">
				{SIGN_OUT_EXPLANATION}
			</Text>
		</div>
	);
}
