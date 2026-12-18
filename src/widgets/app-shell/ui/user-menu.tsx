'use client';

import { type JSX, useId } from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';

import {
	SIGN_OUT_EXPLANATION,
	SIGN_OUT_LABEL,
	SIGN_OUT_PENDING_LABEL,
	useSignOut,
} from '@/features/sign-out';

import { ROLE_LABELS, selectViewer } from '@/entities/session';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';
import {
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
	Text,
} from '@/shared/ui';

export function UserMenu(): JSX.Element | null {
	const viewer = useSelector(selectViewer);
	const { signOut, isSigningOut } = useSignOut();
	const explanationId = useId();

	if (!viewer) return null;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					color="secondary"
					size="sm"
					className="gap-2 ps-1"
				>
					<span
						aria-hidden="true"
						className="flex size-6 items-center justify-center rounded-full bg-sidebar-accent text-body-xs font-semibold text-sidebar-accent-foreground uppercase"
					>
						{viewer.email.charAt(0)}
					</span>
					<span className="max-w-48 truncate text-body-xs font-medium max-sm:sr-only">
						{viewer.email}
					</span>
					<ChevronDown aria-hidden="true" className="text-muted-foreground" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-72">
				<DropdownMenuLabel className="flex flex-col gap-0.5">
					<Text as="span" className="truncate font-medium">
						{viewer.email}
					</Text>
					<Text as="span" size="xs" variant="secondary">
						{ROLE_LABELS[viewer.role]}
					</Text>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link href={ROUTING_PATH.SETTINGS.ROOT}>
						<UserRound aria-hidden="true" />
						{PAGE_TITLES.SETTINGS.ROOT}
					</Link>
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem
					variant="destructive"
					disabled={isSigningOut}
					aria-describedby={explanationId}
					onSelect={(event) => {
						// Kept open so the item shows the sign-out under way.
						event.preventDefault();
						void signOut();
					}}
				>
					<LogOut aria-hidden="true" />
					{isSigningOut ? SIGN_OUT_PENDING_LABEL : SIGN_OUT_LABEL}
				</DropdownMenuItem>
				<Text
					id={explanationId}
					size="xs"
					variant="secondary"
					className="px-1.5 pt-1 pb-1.5"
				>
					{SIGN_OUT_EXPLANATION}
				</Text>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
