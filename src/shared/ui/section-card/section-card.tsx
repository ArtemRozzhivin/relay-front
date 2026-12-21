import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';

import { Panel, PanelBody, PanelHeader } from '../panel';

type SectionCardContent =
	| { flush?: false; contentClassName?: string }
	| { flush: true; contentClassName?: never };

type SectionCardProps = SectionCardContent & {
	headingId: string;
	title: ReactNode;
	description?: ReactNode;
	status?: ReactNode;
	action?: ReactNode;
	className?: string;
	headerClassName?: string;
	children?: ReactNode;
};

export function SectionCard({
	headingId,
	title,
	description,
	status,
	action,
	flush,
	className,
	headerClassName,
	contentClassName,
	children,
}: SectionCardProps): JSX.Element {
	return (
		<Panel
			as="section"
			aria-labelledby={headingId}
			className={cn('text-body-sm', className)}
		>
			<PanelHeader
				headingId={headingId}
				title={title}
				description={description}
				status={status}
				action={action}
				// With nothing under it, its rule would double the card's own edge.
				className={cn('last:border-b-0', headerClassName)}
			/>
			{flush ? (
				children
			) : (
				<PanelBody className={cn('flex-1', contentClassName)}>
					{children}
				</PanelBody>
			)}
		</Panel>
	);
}
