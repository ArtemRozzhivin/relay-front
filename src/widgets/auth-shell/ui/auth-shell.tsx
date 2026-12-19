import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { Logo, Text } from '@/shared/ui';

import { AUTH_SHELL_COPY } from '../config';
import { RelayMotif } from './relay-motif';

const FACT_ALIGN = ['text-left', 'text-center', 'text-right'] as const;

// Top-aligned in a fixed box: the title stays put as errors appear, level with the statement.
const CONTENT_BOX = 'lg:min-h-96';

function BrandPanel(): JSX.Element {
	return (
		<div className="hidden min-w-0 p-3 lg:flex">
			{/* pt-11 pb-5 centre its box over the same band as the form's, below the logo row. */}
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
						{AUTH_SHELL_COPY.statement}
					</Text>
					<div className="flex flex-col gap-4">
						<RelayMotif />
						<ul className="grid grid-cols-3 gap-6">
							{AUTH_SHELL_COPY.facts.map((fact, index) => (
								<li key={fact} className={FACT_ALIGN[index]}>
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

export function AuthShell({ children }: { children: ReactNode }): JSX.Element {
	return (
		<main className="grid min-h-dvh bg-card lg:grid-cols-2">
			<div className="flex min-w-0 flex-col px-6 py-8 sm:px-10">
				<div className="mx-auto flex w-full max-w-sm flex-col gap-3 lg:mx-0 lg:max-w-none">
					<Logo />
					<Text variant="secondary" className="lg:hidden">
						{AUTH_SHELL_COPY.statement}
					</Text>
				</div>
				<div className="mx-auto flex w-full max-w-sm flex-1 flex-col pt-10 lg:justify-center lg:pt-0">
					<div className={CONTENT_BOX}>{children}</div>
				</div>
			</div>
			<BrandPanel />
		</main>
	);
}
