import type { JSX } from 'react';

import { cn } from '@/shared/lib';

interface LogoMarkProps {
	className?: string;
}

// The same drawing as app/icon.svg: one lane splits in two and meets again at the amber end node.
export function LogoMark({ className }: LogoMarkProps): JSX.Element {
	return (
		<svg
			viewBox="0 0 32 32"
			aria-hidden="true"
			focusable="false"
			className={cn('size-6 shrink-0', className)}
		>
			<rect width="32" height="32" rx="8" className="fill-brand" />
			<g
				fill="none"
				strokeWidth="3.4"
				strokeLinecap="round"
				className="stroke-brand-foreground"
			>
				<path d="M7 16C11 16 11.5 8.5 16 8.5S21 16 25 16" />
				<path d="M7 16C11 16 11.5 23.5 16 23.5S21 16 25 16" />
			</g>
			<circle cx="7" cy="16" r="3.4" className="fill-brand-foreground" />
			<circle cx="25" cy="16" r="3.4" className="fill-signal" />
		</svg>
	);
}

interface LogoProps {
	className?: string;
}

export function Logo({ className }: LogoProps): JSX.Element {
	return (
		<span
			className={cn(
				'inline-flex items-center gap-2 text-foreground select-none',
				className,
			)}
		>
			<LogoMark />
			<span className="text-body-md font-semibold tracking-tight font-stretch-90%">
				Relay
			</span>
		</span>
	);
}
