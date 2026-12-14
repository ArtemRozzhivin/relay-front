import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';

import { Container } from '../container';
import { H1, Text } from '../text';

type PageHeaderProps = {
	title: ReactNode;
	description?: ReactNode;
	action?: ReactNode;
};

export function PageHeader({
	title,
	description,
	action,
}: PageHeaderProps): JSX.Element {
	const heading = (
		<div className="flex flex-col gap-2">
			<H1>{title}</H1>
			{description === undefined ? null : (
				<Text variant="secondary">{description}</Text>
			)}
		</div>
	);

	if (action === undefined) return heading;

	return (
		<div className="flex flex-wrap items-start justify-between gap-4">
			{heading}
			{action}
		</div>
	);
}

type PageShellProps = {
	className?: string;
	children?: ReactNode;
} & (PageHeaderProps | { title?: never; description?: never; action?: never });

export function PageShell({
	title,
	description,
	action,
	className,
	children,
}: PageShellProps): JSX.Element {
	return (
		<main className="py-16">
			<Container className={cn('flex flex-col gap-8', className)}>
				{title === undefined ? null : (
					<PageHeader title={title} description={description} action={action} />
				)}
				{children}
			</Container>
		</main>
	);
}
