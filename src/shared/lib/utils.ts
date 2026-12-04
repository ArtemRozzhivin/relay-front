import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// globals.css adds `--text-body-*` font sizes and a `--shadow-card` shadow;
// unknown to tailwind-merge, they read as colours, so `text-muted-foreground`
// would drop the size (CCR-W1a-4) and `shadow-sm` wouldn't replace the card's.
const twMerge = extendTailwindMerge({
	extend: {
		theme: {
			text: [
				'body-xs',
				'body-sm',
				'body-md',
				'body-lg',
				'body-xl',
				'body-2xl',
				'body-3xl',
				'body-4xl',
				'body-5xl',
				'body-6xl',
				'body-7xl',
			],
			shadow: ['card'],
		},
	},
});

/**
 * Joins class names (`clsx`) and drops the ones a later class overrides
 * (`tailwind-merge`, taught the `text-body-*` sizes and the `shadow-card`
 * shadow of `globals.css`).
 */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
