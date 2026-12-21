'use client';

import type { JSX, ReactNode, RefObject } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';

import { cn } from '@/shared/lib';
import { useReturnFocus } from '@/shared/lib/hooks';

import { Button } from '../button';
import { H2 } from '../text';

// No slide: it adds to the centring translate and sends the dialog in diagonally.
const modalVariants = cva(
	'fixed top-1/2 left-1/2 z-50 grid max-h-9/10 w-full -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border border-border bg-popover p-0 text-popover-foreground shadow-lg outline-none duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:zoom-out-95 motion-safe:data-[state=open]:zoom-in-95',
	{
		variants: {
			size: {
				sm: 'max-w-sm',
				md: 'max-w-md',
				lg: 'max-w-lg',
				xl: 'max-w-xl',
				'2xl': 'max-w-2xl',
			},
		},
		defaultVariants: { size: 'md' },
	},
);

export type ModalSize = NonNullable<VariantProps<typeof modalVariants>['size']>;

export interface ModalProps {
	open: boolean;
	onClose: () => void;
	title: string;
	// Read with the title through aria-describedby; it sits in a <p>, so phrasing content only.
	description?: ReactNode;
	children?: ReactNode;
	footer?: ReactNode;
	className?: string;
	size?: ModalSize;
	align?: 'center' | 'left';
	hideHeader?: boolean;
	dismissOnOutsideClick?: boolean;
	// Where focus goes on close when what opened the dialog has left the page meanwhile.
	returnFocusTo?: RefObject<HTMLElement | null>;
}

export function Modal({
	open,
	onClose,
	title,
	description,
	children,
	footer,
	className,
	size,
	align = 'center',
	hideHeader = false,
	dismissOnOutsideClick = true,
	returnFocusTo,
}: ModalProps): JSX.Element {
	const returnFocus = useReturnFocus(open, returnFocusTo);

	return (
		<DialogPrimitive.Root
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) onClose();
			}}
		>
			<DialogPrimitive.Portal>
				<DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
				<DialogPrimitive.Content
					// Radix returns focus only to a DialogPrimitive.Trigger, which this controlled modal has none of.
					onCloseAutoFocus={(event) => {
						event.preventDefault();
						returnFocus();
					}}
					onInteractOutside={
						dismissOnOutsideClick
							? undefined
							: (event) => event.preventDefault()
					}
					className={cn(modalVariants({ size }), className)}
				>
					{hideHeader ? (
						<>
							<DialogPrimitive.Title asChild>
								<span className="sr-only">{title}</span>
							</DialogPrimitive.Title>
							{description ? (
								<DialogPrimitive.Description asChild>
									<span className="sr-only">{description}</span>
								</DialogPrimitive.Description>
							) : null}
							<DialogPrimitive.Close asChild>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="absolute top-3 right-3 z-10 shrink-0"
									aria-label="Close"
								>
									<X className="size-5" />
								</Button>
							</DialogPrimitive.Close>
							{children ? <div className="p-6">{children}</div> : null}
						</>
					) : (
						<>
							<div className="flex items-start justify-between gap-3 px-6 pt-5">
								<div className="flex min-w-0 flex-1 flex-col gap-1 pt-1.5">
									<DialogPrimitive.Title asChild>
										<H2
											className={cn(
												'text-foreground',
												align === 'center' ? 'text-center' : 'text-left',
											)}
										>
											{title}
										</H2>
									</DialogPrimitive.Title>
									{description ? (
										<DialogPrimitive.Description asChild>
											<p
												className={cn(
													'max-w-lg text-body-sm text-muted-foreground',
													align === 'center'
														? 'mx-auto text-center'
														: 'text-left',
												)}
											>
												{description}
											</p>
										</DialogPrimitive.Description>
									) : null}
								</div>
								<DialogPrimitive.Close asChild>
									<Button
										type="button"
										variant="ghost"
										size="icon"
										className="-mr-2 shrink-0"
										aria-label="Close"
									>
										<X className="size-5" />
									</Button>
								</DialogPrimitive.Close>
							</div>

							{children ? (
								<div className="px-6 last:pb-5">{children}</div>
							) : null}

							{footer ? (
								<div className="flex w-full min-w-0 items-center justify-end gap-3 px-6 pb-5">
									{footer}
								</div>
							) : null}
						</>
					)}
				</DialogPrimitive.Content>
			</DialogPrimitive.Portal>
		</DialogPrimitive.Root>
	);
}
