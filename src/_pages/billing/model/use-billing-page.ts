'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { type Billing, useGetBilling } from '@/entities/billing';

import type { RelayError } from '@/shared/types';
import { toast } from '@/shared/ui';

import {
	BILLING_COPY as COPY,
	UPGRADE_POLL_MS,
	UPGRADE_TIMEOUT_MS,
} from '../config';
import { useStripeReturn } from './use-stripe-return';

type UpgradePhase = 'idle' | 'awaiting' | 'polling' | 'timed-out' | 'upgraded';

export type UpgradeNotice = 'upgrading' | 'slow' | null;

interface UseBillingPageReturn {
	billing: Billing | undefined;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => void;
	upgradeNotice: UpgradeNotice;
	startUpgrading: () => void;
}

const toastUpgraded = (): void => {
	toast.success(COPY.upgraded);
};

const toastNoCharge = (): void => {
	toast.info(COPY.noCharge);
};

// Strict Mode runs a mount effect twice: the ref keeps each occasion to one toast.
function useToastOnce(when: boolean, show: () => void): void {
	const shown = useRef(false);

	useEffect(() => {
		if (!when) {
			shown.current = false;
			return;
		}
		if (shown.current) return;
		shown.current = true;
		show();
	}, [when, show]);
}

function useRefetchWhenRestored(refetch: () => void): void {
	useEffect(() => {
		const refetchIfRestored = (event: PageTransitionEvent): void => {
			if (event.persisted) refetch();
		};
		window.addEventListener('pageshow', refetchIfRestored);
		return () => window.removeEventListener('pageshow', refetchIfRestored);
	}, [refetch]);
}

function upgradeNoticeFor(
	phase: UpgradePhase,
	billing: Billing | undefined,
): UpgradeNotice {
	if (billing?.plan !== 'FREE') return null;
	if (phase === 'polling') return 'upgrading';
	if (phase === 'timed-out') return 'slow';
	return null;
}

export function useBillingPage(): UseBillingPageReturn {
	const stripeReturn = useStripeReturn();
	const [phase, setPhase] = useState<UpgradePhase>(
		stripeReturn === 'checkout-success' ? 'awaiting' : 'idle',
	);
	const { billing, isLoading, error, refetch } = useGetBilling({
		pollingInterval: phase === 'polling' ? UPGRADE_POLL_MS : 0,
	});
	const plan = billing?.plan;

	// The plan comes from GET /billing alone: its first answer decides whether to poll at all.
	if ((phase === 'awaiting' || phase === 'polling') && plan === 'PRO') {
		setPhase('upgraded');
	} else if (phase === 'awaiting' && plan === 'FREE') {
		setPhase('polling');
	}

	useEffect(() => {
		if (phase !== 'polling') return undefined;
		const timer = setTimeout(() => setPhase('timed-out'), UPGRADE_TIMEOUT_MS);
		return () => clearTimeout(timer);
	}, [phase]);

	useToastOnce(phase === 'upgraded', toastUpgraded);
	useToastOnce(stripeReturn === 'checkout-cancelled', toastNoCharge);
	useRefetchWhenRestored(refetch);

	const startUpgrading = useCallback(() => setPhase('awaiting'), []);

	return {
		billing,
		isLoading,
		error,
		refetch,
		upgradeNotice: upgradeNoticeFor(phase, billing),
		startUpgrading,
	};
}
