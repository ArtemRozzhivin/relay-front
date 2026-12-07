import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Unknown to tailwind-merge, globals.css's text-body-* sizes and shadow-card read as colours and get dropped.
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

export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
