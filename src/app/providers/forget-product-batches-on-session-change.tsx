'use client';

import { useEffect, useRef } from 'react';

import { useAppSelector } from '@/app/store';

import {
	claimProductBatches,
	forgetProductBatches,
} from '@/features/process-products';

import { selectSession } from '@/entities/session';

// The tab keeps one account's SKUs and job ids, which the next account in it must not see or reuse.
export function ForgetProductBatchesOnSessionChange(): null {
	const { status, viewer, endReason } = useAppSelector(selectSession);
	const viewerId = viewer?.id ?? null;
	const wasSignedIn = useRef(false);

	useEffect(() => {
		if (viewerId !== null) claimProductBatches(viewerId);
	}, [viewerId]);

	useEffect(() => {
		if (status === 'signed-in') wasSignedIn.current = true;
		if (status !== 'signed-out' || !wasSignedIn.current) return;
		// An expired session's account may sign back in and pick its batches up; another one's claim clears them.
		if (endReason === 'expired') return;
		wasSignedIn.current = false;
		forgetProductBatches();
	}, [status, endReason]);

	return null;
}
