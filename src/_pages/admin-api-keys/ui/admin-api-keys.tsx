'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { selectViewer } from '@/entities/session';

import { Container, H1, Text } from '@/shared/ui';

import { ADMIN_API_KEYS_COPY } from '../config';
import { AdminApiKeysContent } from './admin-api-keys-content';
import { AdminApiKeysForbidden } from './admin-api-keys-forbidden';

export function AdminApiKeysPage(): JSX.Element {
	const isAdmin = useSelector(selectViewer)?.role === 'ADMIN';

	return (
		<main className="py-16">
			<Container className="flex flex-col gap-6">
				<div className="flex flex-col gap-2">
					<H1>{ADMIN_API_KEYS_COPY.title}</H1>
					{isAdmin ? (
						<Text variant="secondary">{ADMIN_API_KEYS_COPY.description}</Text>
					) : null}
				</div>
				{isAdmin ? <AdminApiKeysContent /> : <AdminApiKeysForbidden />}
			</Container>
		</main>
	);
}
