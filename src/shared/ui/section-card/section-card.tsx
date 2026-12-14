import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';

import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '../card';
import { H2 } from '../text';

interface SectionCardProps {
	headingId: string;
	title: ReactNode;
	description?: ReactNode;
	action?: ReactNode;
	className?: string;
	headerClassName?: string;
	actionClassName?: string;
	contentClassName?: string;
	children: ReactNode;
}

export function SectionCard({
	headingId,
	title,
	description,
	action,
	className,
	headerClassName,
	actionClassName,
	contentClassName,
	children,
}: SectionCardProps): JSX.Element {
	return (
		<section aria-labelledby={headingId} className={className}>
			<Card className="h-full">
				<CardHeader className={headerClassName}>
					<CardTitle>
						<H2 id={headingId}>{title}</H2>
					</CardTitle>
					{description ? (
						<CardDescription>{description}</CardDescription>
					) : null}
					{action ? (
						<CardAction className={actionClassName}>{action}</CardAction>
					) : null}
				</CardHeader>
				<CardContent className={cn('flex flex-col gap-4', contentClassName)}>
					{children}
				</CardContent>
			</Card>
		</section>
	);
}
