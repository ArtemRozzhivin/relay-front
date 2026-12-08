import type { JSX, ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import {
	Button,
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
	H2,
} from '@/shared/ui';

type SectionLinkProps = {
	href: string;
	children: ReactNode;
};

export function SectionLink({ href, children }: SectionLinkProps): JSX.Element {
	return (
		<Button asChild variant="link" size="sm">
			<Link href={href}>
				{children}
				<ArrowRight aria-hidden="true" />
			</Link>
		</Button>
	);
}

type OverviewSectionProps = {
	headingId: string;
	title: string;
	description?: ReactNode;
	action?: ReactNode;
	className?: string;
	children: ReactNode;
};

export function OverviewSection({
	headingId,
	title,
	description,
	action,
	className,
	children,
}: OverviewSectionProps): JSX.Element {
	return (
		<section aria-labelledby={headingId} className={className}>
			<Card className="h-full">
				<CardHeader>
					<CardTitle>
						<H2 id={headingId} className="text-xl">
							{title}
						</H2>
					</CardTitle>
					{description ? (
						<CardDescription>{description}</CardDescription>
					) : null}
					{action ? <CardAction>{action}</CardAction> : null}
				</CardHeader>
				<CardContent className="flex flex-col gap-4">{children}</CardContent>
			</Card>
		</section>
	);
}
