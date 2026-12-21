import '@/app/styles/globals.css';

import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { Geist_Mono, Instrument_Sans } from 'next/font/google';

import { AppProvider } from '@/app/providers';

import { SITE_NAME, SITE_STATEMENT, siteOrigin } from '@/shared/config';

// The width axis lets page titles run slightly narrow from the same file.
const instrumentSans = Instrument_Sans({
	subsets: ['latin'],
	variable: '--font-instrument-sans',
	axes: ['wdth'],
});

// Only code-like data (ids, SKUs, file names) is mono, and its metric-matched fallback keeps the late swap still.
const geistMono = Geist_Mono({
	subsets: ['latin'],
	variable: '--font-geist-mono',
	preload: false,
});

export const metadata: Metadata = {
	metadataBase: siteOrigin(),
	title: { default: 'Relay dashboard', template: '%s · Relay' },
	description: SITE_STATEMENT,
	openGraph: { siteName: SITE_NAME, type: 'website' },
	twitter: { card: 'summary_large_image' },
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
			className={`${instrumentSans.variable} ${geistMono.variable}`}
		>
			<body>
				<AppProvider>{children}</AppProvider>
			</body>
		</html>
	);
}
