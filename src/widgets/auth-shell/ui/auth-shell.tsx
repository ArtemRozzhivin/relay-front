import { type JSX, type ReactNode, Suspense } from 'react';

import { SITE_STATEMENT } from '@/shared/config';
import { cn } from '@/shared/lib';
import { H1, Logo, Text } from '@/shared/ui';

import { AUTH_SHELL_COPY } from '../config';
import { AuthFormLoading } from './auth-form-loading';
import { RedirectIfSignedIn } from './redirect-if-signed-in';
import { RelayMotif } from './relay-motif';

// At least 24rem, top-aligned: the title stays level with the statement; taller content moves it.
const CONTENT_BOX = 'lg:min-h-96';

function BrandPanel(): JSX.Element {
	return (
		<div className="hidden min-w-0 p-3 lg:flex">
			{/* Mirrors the form column: pt-11 = its py-8 + the 24px logo row − p-3; pb-5 = py-8 − p-3. */}
			<div className="flex min-w-0 flex-1 flex-col justify-center rounded-lg bg-background px-12 pt-11 pb-5">
				<div
					className={cn(
						'mx-auto flex w-full max-w-xl flex-col gap-12',
						CONTENT_BOX,
					)}
				>
					<Text
						size="4xl"
						className="max-w-lg leading-tight font-medium tracking-tight font-stretch-90%"
					>
						{SITE_STATEMENT}
					</Text>
					<div className="flex flex-col gap-4">
						<RelayMotif />
						<ul className="grid grid-cols-3 gap-6">
							{AUTH_SHELL_COPY.facts.map((fact) => (
								<li
									key={fact}
									className="text-center first:text-left last:text-right"
								>
									<Text variant="secondary" className="text-balance">
										{fact}
									</Text>
								</li>
							))}
						</ul>
					</div>
				</div>
			</div>
		</div>
	);
}

export type AuthShellProps = { title: string; children: ReactNode };

export function AuthShell({ title, children }: AuthShellProps): JSX.Element {
	return (
		<main className="grid min-h-dvh bg-card lg:grid-cols-2">
			<div className="flex min-w-0 flex-col px-6 py-8 sm:px-10">
				<div className="mx-auto flex w-full max-w-sm flex-col gap-3 lg:mx-0 lg:max-w-none">
					<Logo />
					<Text variant="secondary" className="lg:hidden">
						{SITE_STATEMENT}
					</Text>
				</div>
				<div className="mx-auto flex w-full max-w-sm flex-1 flex-col pt-10 lg:justify-center lg:pt-0">
					<div className={cn('flex flex-col gap-6', CONTENT_BOX)}>
						<H1>{title}</H1>
						{/* The guard reads the URL, so a static build renders this fallback in its place. */}
						<Suspense fallback={<AuthFormLoading />}>
							<RedirectIfSignedIn>{children}</RedirectIfSignedIn>
						</Suspense>
					</div>
				</div>
			</div>
			<BrandPanel />
		</main>
	);
}
