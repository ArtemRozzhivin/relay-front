import type { ComponentProps, JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';

import { H2, Text } from '../text';

type PanelProps = ComponentProps<'div'> & {
	as?: 'div' | 'section';
};

// Clipped, so a table's hovered last row keeps the rounded corners.
export function Panel({
	as: Component = 'div',
	className,
	...props
}: PanelProps): JSX.Element {
	return (
		<Component
			data-slot="panel"
			className={cn(
				'flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground',
				className,
			)}
			{...props}
		/>
	);
}

type PanelHeaderProps = {
	title: ReactNode;
	headingId?: string;
	description?: ReactNode;
	status?: ReactNode;
	action?: ReactNode;
	className?: string;
};

export function PanelHeader({
	title,
	headingId,
	description,
	status,
	action,
	className,
}: PanelHeaderProps): JSX.Element {
	return (
		<div
			data-slot="panel-header"
			className={cn(
				'flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3',
				className,
			)}
		>
			<div className="flex min-w-0 flex-col gap-0.5">
				{status === undefined ? (
					<H2 id={headingId}>{title}</H2>
				) : (
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<H2 id={headingId}>{title}</H2>
						{status}
					</div>
				)}
				{description === undefined ? null : (
					<Text size="xs" variant="secondary">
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

export function PanelToolbar({
	className,
	...props
}: ComponentProps<'div'>): JSX.Element {
	return (
		<div
			data-slot="panel-toolbar"
			className={cn(
				'flex flex-wrap items-end gap-3 border-b border-border px-4 py-3',
				className,
			)}
			{...props}
		/>
	);
}

export function PanelBody({
	className,
	...props
}: ComponentProps<'div'>): JSX.Element {
	return (
		<div
			data-slot="panel-body"
			className={cn('flex flex-col gap-4 p-4', className)}
			{...props}
		/>
	);
}

// Load more's status region outlives its button: with no button left, the footer folds to nothing.
export function PanelFooter({
	className,
	...props
}: ComponentProps<'div'>): JSX.Element {
	return (
		<div
			data-slot="panel-footer"
			className={cn(
				'flex flex-wrap items-center justify-center gap-3 border-t border-border px-4 py-3 not-has-[button,a]:border-t-0 not-has-[button,a]:py-0',
				className,
			)}
			{...props}
		/>
	);
}
