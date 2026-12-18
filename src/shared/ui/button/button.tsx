import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';

import { cn } from '@/shared/lib';

const buttonVariants = cva(
	"group/button inline-flex shrink-0 items-center justify-center cursor-pointer border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all select-none active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-destructive-text aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				solid:
					'bg-(--btn-bg) text-(--btn-fg) hover:bg-(--btn-bg-hover) aria-expanded:bg-(--btn-bg) aria-expanded:text-(--btn-fg)',
				outline:
					'border border-(--btn-border) bg-(--btn-tint) text-(--btn-text) hover:bg-(--btn-tint-hover) hover:text-(--btn-text) aria-expanded:bg-(--btn-tint) aria-expanded:text-(--btn-text)',
				ghost: 'text-(--btn-text) hover:bg-(--btn-muted)',
				link: 'text-(--btn-text) underline-offset-4 hover:underline',
			},
			// Empty on purpose: globals.css sets the --btn-* vars from data-color, and the variant
			// classes above pick which of them to paint.
			color: {
				primary: '',
				secondary: '',
				destructive: '',
			},
			rounded: {
				sm: 'rounded-sm',
				lg: 'rounded-lg',
				full: 'rounded-full',
			},
			size: {
				default:
					'h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5',
				xs: "h-7 gap-1 px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
				sm: "h-8 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
				xl: 'h-10 gap-1.5 px-5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3',
				icon: 'size-8',
				'icon-xs': "size-6 [&_svg:not([class*='size-'])]:size-3",
			},
		},
		defaultVariants: {
			variant: 'solid',
			color: 'primary',
			size: 'default',
			rounded: 'sm',
		},
	},
);

type ButtonProps = React.ComponentProps<'button'> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	};

function isAriaDisabled(value: ButtonProps['aria-disabled']): boolean {
	return value === true || value === 'true';
}

// Enter and Space reach a button as a click, so this stops a keyboard press and a submit too.
function ignoreActivation(event: React.MouseEvent<HTMLButtonElement>): void {
	event.preventDefault();
}

function Button({
	className,
	variant = 'solid',
	color = 'primary',
	size = 'default',
	rounded = 'sm',
	asChild = false,
	onClick,
	...props
}: ButtonProps): React.JSX.Element {
	const Comp = asChild ? Slot.Root : 'button';

	return (
		<Comp
			{...props}
			onClick={
				isAriaDisabled(props['aria-disabled']) ? ignoreActivation : onClick
			}
			data-slot="button"
			data-variant={variant}
			data-color={color}
			data-size={size}
			className={cn(
				buttonVariants({ variant, color, size, rounded, className }),
			)}
		/>
	);
}

export { Button, buttonVariants };
