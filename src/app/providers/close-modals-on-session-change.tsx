'use client';

import { useEffect, useRef } from 'react';

import { useAppSelector } from '@/app/store';

import { selectSessionStatus, selectViewer } from '@/entities/session';

import { useModal } from '@/shared/ui';

// ModalRenderer sits outside SessionGate, so a page that unmounts when the session ends or changes
// account leaves its modals open.
export function CloseModalsOnSessionChange(): null {
	const status = useAppSelector(selectSessionStatus);
	const viewerId = useAppSelector(selectViewer)?.id ?? null;
	const { closeAllModals } = useModal();
	const openedFor = useRef(viewerId);

	useEffect(() => {
		if (status === 'signed-out') closeAllModals();
	}, [status, closeAllModals]);

	useEffect(() => {
		const previous = openedFor.current;
		openedFor.current = viewerId;
		if (previous !== null && viewerId !== null && previous !== viewerId) {
			closeAllModals();
		}
	}, [viewerId, closeAllModals]);

	return null;
}
