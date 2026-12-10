'use client';

import { type JSX, useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';

import { Button } from '../button';

export function ThemeToggle(): JSX.Element {
	const { resolvedTheme, setTheme } = useTheme();
	const [mounted, setMounted] = useState(false);

	// eslint-disable-next-line react-hooks/set-state-in-effect
	useEffect(() => setMounted(true), []);

	const isDark = mounted && resolvedTheme === 'dark';

	return (
		<Button
			type="button"
			variant="outline"
			color="secondary"
			size="icon"
			aria-label="Dark theme"
			aria-pressed={isDark}
			onClick={() => setTheme(isDark ? 'light' : 'dark')}
		>
			{isDark ? <Moon /> : <Sun />}
		</Button>
	);
}
