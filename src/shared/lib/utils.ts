import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// globals.css token names tailwind-merge can't guess: unlisted, they read as colours or never override.
const twMerge = extendTailwindMerge({
	extend: {
		theme: {
			text: [
				'title',
				'section',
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
			container: ['container', 'container-sm'],
			animate: ['progress-indeterminate', 'track-pulse'],
		},
	},
});

export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
