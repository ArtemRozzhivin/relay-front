import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';

import { Container } from '../container';
import { H1, Text } from '../text';

type PageHeaderProps = {
	title: ReactNode;
	description?: ReactNode;
	status?: ReactNode;
	action?: ReactNode;
};

export function PageHeader({
	title,
	description,
	status,
	action,
}: PageHeaderProps): JSX.Element {
	return (
		<div
			data-slot="page-header"
			className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3"
		>
			<div className="flex min-w-0 flex-col gap-1">
				{status === undefined ? (
					<H1>{title}</H1>
				) : (
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
						<H1>{title}</H1>
						{status}
					</div>
				)}
				{description === undefined ? null : (
					<Text variant="secondary" className="max-w-3xl">
						{description}
					</Text>
				)}
			</div>
			{action === undefined ? null : (
				<div className="flex flex-wrap items-center gap-2">{action}</div>
			)}
		</div>
	);
}

type PageShellProps = {
	className?: string;
	children?: ReactNode;
} & (
	| PageHeaderProps
	| {
			title?: never;
			description?: never;
			status?: never;
			action?: never;
	  }
);

export function PageShell({
	title,
	description,
	status,
	action,
	className,
	children,
}: PageShellProps): JSX.Element {
	return (
		<main className="pt-6 pb-16">
			<Container className={cn('flex flex-col gap-6', className)}>
				{title === undefined ? null : (
					<PageHeader
						title={title}
						description={description}
						status={status}
						action={action}
					/>
				)}
				{children}
			</Container>
		</main>
	);
}
