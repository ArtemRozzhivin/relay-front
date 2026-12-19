'use client';

import { useModal } from '@/shared/ui';

import { useOnSessionChange } from './use-on-session-change';

// ModalRenderer sits outside SessionGate, so a page that unmounts when the session ends or changes
// account leaves its modals open.
export function CloseModalsOnSessionChange(): null {
	const { closeAllModals } = useModal();
	useOnSessionChange(closeAllModals);

	return null;
}
