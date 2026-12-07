'use client';

import { useEffect } from 'react';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus } from '@/entities/session';

import { useModal } from '@/shared/ui';

// ModalRenderer sits outside SessionGate, so a page that unmounts on sign-out leaves its modals open.
export function CloseModalsOnSignOut(): null {
	const status = useAppSelector(selectSessionStatus);
	const { closeAllModals } = useModal();

	useEffect(() => {
		if (status === 'signed-out') closeAllModals();
	}, [status, closeAllModals]);

	return null;
}
