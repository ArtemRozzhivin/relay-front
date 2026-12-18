import { type ComponentProps, type HTMLAttributes, type JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

const headingVariants = cva('scroll-m-20 font-semibold text-foreground', {
	variants: {
		level: {
			1: 'text-title font-stretch-90%',
			2: 'text-section',
			3: 'text-body-sm',
			4: 'text-body-sm font-medium',
			5: 'text-body-xs',
			6: 'text-body-xs font-medium',
		},
	},
});

const textVariants = cva('font-normal', {
	variants: {
		size: {
			xs: 'text-body-xs',
			sm: 'text-body-sm',
			md: 'text-body-md',
			lg: 'text-body-lg',
			xl: 'text-body-xl',
			'2xl': 'text-body-2xl',
			'3xl': 'text-body-3xl',
			'4xl': 'text-body-4xl',
			'5xl': 'text-body-5xl',
			'6xl': 'text-body-6xl',
			'7xl': 'text-body-7xl',
		},
		variant: {
			base: 'text-foreground',
			secondary: 'text-muted-foreground',
		},
	},
	defaultVariants: {
		size: 'sm',
		variant: 'base',
	},
});

type TextProps = HTMLAttributes<HTMLElement> &
	VariantProps<typeof textVariants> & {
		as?: 'p' | 'span' | 'div' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
	};

export function H1({ className, ...props }: ComponentProps<'h1'>): JSX.Element {
	return (
		<h1 className={cn(headingVariants({ level: 1 }), className)} {...props} />
	);
}

export function H2({ className, ...props }: ComponentProps<'h2'>): JSX.Element {
	return (
		<h2 className={cn(headingVariants({ level: 2 }), className)} {...props} />
	);
}

export function H3({ className, ...props }: ComponentProps<'h3'>): JSX.Element {
	return (
		<h3 className={cn(headingVariants({ level: 3 }), className)} {...props} />
	);
}

export function H4({ className, ...props }: ComponentProps<'h4'>): JSX.Element {
	return (
		<h4 className={cn(headingVariants({ level: 4 }), className)} {...props} />
	);
}

export function H5({ className, ...props }: ComponentProps<'h5'>): JSX.Element {
	return (
		<h5 className={cn(headingVariants({ level: 5 }), className)} {...props} />
	);
}

export function H6({ className, ...props }: ComponentProps<'h6'>): JSX.Element {
	return (
		<h6 className={cn(headingVariants({ level: 6 }), className)} {...props} />
	);
}

export function Text({
	className,
	as: Component = 'p',
	size,
	variant,
	...props
}: TextProps): JSX.Element {
	return (
		<Component
			className={cn(textVariants({ size, variant }), className)}
			{...props}
		/>
	);
}
