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

/**
 * Status tones: seven visual states plus `neutral`. Tones are visual only; the
 * entity that owns a status decides which tone it gets.
 */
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

// Every tone carries an icon as well as a colour, so no state depends on colour alone (X-A11Y-01).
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

const badgeVariants = cva(
	'group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!',
	{
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground [a]:hover:bg-primary/80',
				secondary:
					'bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80',
				destructive:
					'bg-destructive/10 text-destructive-text focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20',
				outline:
					'border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground',
				ghost:
					'hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50',
				link: 'text-primary-text underline-offset-4 hover:underline',
			},
			tone: {
				waiting: 'bg-status-waiting text-status-waiting-foreground',
				running: 'bg-status-running text-status-running-foreground',
				retrying: 'bg-status-retrying text-status-retrying-foreground',
				done: 'bg-status-done text-status-done-foreground',
				failed: 'bg-status-failed text-status-failed-foreground',
				cancelled: 'bg-status-cancelled text-status-cancelled-foreground',
				'completed-with-errors':
					'bg-status-completed-with-errors text-status-completed-with-errors-foreground',
				// Outlined, so it never reads as the (also grey) cancelled tone.
				neutral: 'border-border text-foreground',
			},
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
				/** The status label. Always rendered: the colour and icon only repeat it. */
				children: React.ReactNode;
		  }
	);

/**
 * shadcn's badge, plus status tones.
 *
 * With `tone`, the badge takes that tone's `--status-*` colours (from
 * `globals.css`) and puts the tone's icon, `aria-hidden`, before the label, so
 * the label carries the meaning and colour never stands alone. The running
 * spinner turns only under `prefers-reduced-motion: no-preference`. `tone` and
 * `variant` are exclusive: without a tone, the shadcn variants apply as before.
 */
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

export { BADGE_TONES, Badge, type BadgeTone, badgeVariants };
