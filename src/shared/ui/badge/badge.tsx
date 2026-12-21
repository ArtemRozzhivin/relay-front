import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import {
	Ban,
	Check,
	Circle,
	Clock,
	LoaderCircle,
	type LucideIcon,
	RotateCw,
	TriangleAlert,
	X,
} from 'lucide-react';
import { Slot } from 'radix-ui';

import { cn } from '@/shared/lib';

const BADGE_TONES = [
	'waiting',
	'running',
	'retrying',
	'done',
	'failed',
	'cancelled',
	'completed-with-errors',
	'neutral',
] as const;

type BadgeTone = (typeof BADGE_TONES)[number];

const TONE_ICONS: Record<BadgeTone, LucideIcon> = {
	waiting: Clock,
	running: LoaderCircle,
	retrying: RotateCw,
	done: Check,
	failed: X,
	cancelled: Ban,
	'completed-with-errors': TriangleAlert,
	neutral: Circle,
};

const TONE_CLASS_NAMES = {
	waiting: 'bg-status-waiting text-status-waiting-foreground',
	running: 'bg-status-running text-status-running-foreground',
	retrying: 'bg-status-retrying text-status-retrying-foreground',
	done: 'bg-status-done text-status-done-foreground',
	failed: 'bg-status-failed text-status-failed-foreground',
	cancelled: 'bg-status-cancelled text-status-cancelled-foreground',
	'completed-with-errors':
		'bg-status-completed-with-errors text-status-completed-with-errors-foreground',
	// Outlined, so it never reads as the grey cancelled tone.
	neutral: 'border-border text-foreground',
} satisfies Record<BadgeTone, string>;

const badgeVariants = cva(
	'group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm border border-transparent px-1.5 py-0.5 text-xs font-medium whitespace-nowrap transition-all has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 aria-invalid:border-destructive-text aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!',
	{
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground [a]:hover:bg-primary/80',
				secondary:
					'bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80',
				destructive:
					'bg-destructive/10 text-destructive-text dark:bg-destructive/20 [a]:hover:bg-destructive/20',
				outline:
					'border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground',
				ghost:
					'hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50',
				link: 'text-primary-text underline-offset-4 hover:underline',
			},
			tone: TONE_CLASS_NAMES,
		},
		defaultVariants: {
			variant: 'default',
		},
	},
);

type BadgeProps = Omit<React.ComponentProps<'span'>, 'children'> & {
	asChild?: boolean;
} & (
		| {
				tone?: never;
				variant?: VariantProps<typeof badgeVariants>['variant'];
				children?: React.ReactNode;
		  }
		| {
				tone: BadgeTone;
				variant?: never;
				children: React.ReactNode;
		  }
	);

function Badge({
	className,
	variant = 'default',
	tone,
	asChild = false,
	children,
	...props
}: BadgeProps) {
	const Comp = asChild ? Slot.Root : 'span';
	const Icon = tone ? TONE_ICONS[tone] : null;

	return (
		<Comp
			data-slot="badge"
			data-variant={tone ? undefined : variant}
			data-tone={tone}
			className={cn(
				badgeVariants(tone ? { variant: null, tone } : { variant }),
				className,
			)}
			{...props}
		>
			{Icon ? (
				<Icon
					aria-hidden="true"
					data-icon="inline-start"
					className={cn(tone === 'running' && 'motion-safe:animate-spin')}
				/>
			) : null}
			<Slot.Slottable>{children}</Slot.Slottable>
		</Comp>
	);
}

const countBadgeVariants = cva('min-w-5 tabular-nums', {
	variants: {
		tone: {
			muted: 'bg-muted text-muted-foreground',
			failed: TONE_CLASS_NAMES.failed,
		},
	},
	defaultVariants: { tone: 'muted' },
});

type CountBadgeProps = React.ComponentProps<'span'> &
	VariantProps<typeof countBadgeVariants>;

function CountBadge({ tone, className, ...props }: CountBadgeProps) {
	return (
		<span
			data-slot="count-badge"
			data-tone={tone ?? 'muted'}
			className={cn(
				badgeVariants({ variant: null }),
				countBadgeVariants({ tone }),
				className,
			)}
			{...props}
		/>
	);
}

export {
	BADGE_TONES,
	Badge,
	type BadgeTone,
	badgeVariants,
	CountBadge,
	countBadgeVariants,
};
