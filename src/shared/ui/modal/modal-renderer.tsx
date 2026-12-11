'use client';

import type { JSX } from 'react';

import { Modal } from './modal';
import { useModal } from './modal-context';

export function ModalRenderer(): JSX.Element {
	const { modals, closeModal } = useModal();

	return (
		<>
			{modals.map(({ id, onClose: _onClose, ...config }) => (
				<Modal key={id} {...config} open onClose={() => closeModal(id)} />
			))}
		</>
	);
}
