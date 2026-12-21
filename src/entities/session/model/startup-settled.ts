'use client';

import { createContext, useContext } from 'react';

// No gate above means no start-up answer yet, so nothing may treat the status as known.
export const StartupSettledContext = createContext(false);

export function useStartupSettled(): boolean {
	return useContext(StartupSettledContext);
}
