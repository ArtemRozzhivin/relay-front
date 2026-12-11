import '@/app/styles/globals.css';

import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';

import { AppProvider } from '@/app/providers';

const geistSans = Geist({
	subsets: ['latin'],
	variable: '--font-geist-sans',
});

// Only secondary text (ids, SKUs) is mono, and its metric-matched fallback keeps the late swap still.
const geistMono = Geist_Mono({
	subsets: ['latin'],
	variable: '--font-geist-mono',
	preload: false,
});

export const metadata: Metadata = {
	title: { default: 'Relay dashboard', template: '%s · Relay' },
	description:
		'Upload a product catalog, watch its background jobs run live, and retry what failed.',
};

export default function RootLayout({
	children,
}: Readonly<{
	children: ReactNode;
}>): ReactNode {
	return (
		// next-themes sets the theme class on <html> before React hydrates.
		<html
			lang="en"
			suppressHydrationWarning
			className={`${geistSans.variable} ${geistMono.variable}`}
		>
			<body>
				<AppProvider>{children}</AppProvider>
			</body>
		</html>
	);
}
