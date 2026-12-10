'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { selectViewer } from '@/entities/session';

import { Container } from '@/shared/ui';

import { AdminApiKeysContent } from './admin-api-keys-content';
import { AdminApiKeysForbidden } from './admin-api-keys-forbidden';

export function AdminApiKeysPage(): JSX.Element {
	const isAdmin = useSelector(selectViewer)?.role === 'ADMIN';

	return (
		<main className="py-16">
			<Container className="flex flex-col gap-6">
				{isAdmin ? <AdminApiKeysContent /> : <AdminApiKeysForbidden />}
			</Container>
		</main>
	);
}
