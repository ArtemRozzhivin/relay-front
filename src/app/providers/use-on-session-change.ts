'use client';

import { useEffect, useRef } from 'react';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus, selectViewer } from '@/entities/session';

// Fires when the session ends, and when another account's session replaces it without ending.
export function useOnSessionChange(onChange: () => void): void {
	const status = useAppSelector(selectSessionStatus);
	const viewerId = useAppSelector(selectViewer)?.id ?? null;
	const seenViewer = useRef(viewerId);

	useEffect(() => {
		if (status === 'signed-out') onChange();
	}, [status, onChange]);

	useEffect(() => {
		const previous = seenViewer.current;
		seenViewer.current = viewerId;
		if (previous !== null && viewerId !== null && previous !== viewerId) {
			onChange();
		}
	}, [viewerId, onChange]);
}
