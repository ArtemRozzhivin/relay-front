'use client';

import {
	createContext,
	type JSX,
	type ReactNode,
	useCallback,
	useContext,
	useRef,
	useState,
} from 'react';

import type { ModalProps } from './modal';

export type ModalConfig = Omit<ModalProps, 'open' | 'onClose'> & {
	id: string;
	onClose?: () => void;
};

interface ModalContextType {
	modals: ModalConfig[];
	openModal: (config: Omit<ModalConfig, 'id'>) => string;
	closeModal: (id: string) => void;
	closeAllModals: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function useModal(): ModalContextType {
	const context = useContext(ModalContext);
	if (!context) {
		throw new Error('useModal must be used within ModalProvider');
	}
	return context;
}

interface ModalProviderProps {
	children: ReactNode;
}

export function ModalProvider({ children }: ModalProviderProps): JSX.Element {
	const [modals, setModals] = useState<ModalConfig[]>([]);
	// Kept in step on every change, so an onClose that closes a modal again finds it already gone.
	const modalsRef = useRef(modals);

	const keep = useCallback((next: ModalConfig[]) => {
		modalsRef.current = next;
		setModals(next);
	}, []);

	const closeModal = useCallback(
		(id: string) => {
			const closing = modalsRef.current.find((m) => m.id === id);
			if (!closing) return;
			keep(modalsRef.current.filter((m) => m.id !== id));
			closing.onClose?.();
		},
		[keep],
	);

	const openModal = useCallback(
		(config: Omit<ModalConfig, 'id'>): string => {
			const id = `modal-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
			keep([...modalsRef.current, { ...config, id }]);
			return id;
		},
		[keep],
	);

	const closeAllModals = useCallback(() => {
		const closing = modalsRef.current;
		keep([]);
		for (const m of closing) m.onClose?.();
	}, [keep]);

	return (
		<ModalContext.Provider
			value={{ modals, openModal, closeModal, closeAllModals }}
		>
			{children}
		</ModalContext.Provider>
	);
}
