'use client';

import { type JSX, useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';

import { Button } from '../button';

const noSubscription = (): (() => void) => () => {};

export function ThemeToggle(): JSX.Element {
	const { resolvedTheme, setTheme } = useTheme();
	// False while hydrating: the server can't know the theme, so the first render must match its light state.
	const isHydrated = useSyncExternalStore(
		noSubscription,
		() => true,
		() => false,
	);

	const isDark = isHydrated && resolvedTheme === 'dark';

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
