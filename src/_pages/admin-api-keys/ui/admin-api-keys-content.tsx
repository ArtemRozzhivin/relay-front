'use client';

import type { JSX } from 'react';

import { AdminRevokeApiKeys } from '@/features/admin-revoke-api-keys';

import { useGetAdminApiKeys } from '@/entities/api-key';

import { API_ERROR_CODES } from '@/shared/config';
import { H2, PageHeader, Panel, PanelToolbar, Text } from '@/shared/ui';

import { ADMIN_API_KEYS_COPY } from '../config';
import { useAdminApiKeysFilters } from '../model';
import {
	EmailFilterNotValid,
	NoApiKeysYet,
	NoMatchingApiKeys,
} from './admin-api-keys-empty-state';
import { AdminApiKeysFilterBar } from './admin-api-keys-filter-bar';
import { AdminApiKeysForbidden } from './admin-api-keys-forbidden';
import { AdminApiKeysTable } from './admin-api-keys-table';

const REVOKE_HEADING_ID = 'admin-api-keys-revoke-heading';

export function AdminApiKeysContent(): JSX.Element {
	const {
		filters,
		emailInput,
		emailError,
		revokeTarget,
		hasFilters,
		setEmail,
		setStatus,
		clearFilters,
	} = useAdminApiKeysFilters();
	const isEmailInvalid = emailError !== null;
	// A mistyped address must not list every account's keys as though it were no filter.
	const list = useGetAdminApiKeys(isEmailInvalid ? null : filters);

	// The role check above only picks what to render; the API's refusal is the one that counts.
	if (list.error?.code === API_ERROR_CODES.FORBIDDEN) {
		return <AdminApiKeysForbidden />;
	}

	return (
		<>
			<PageHeader
				title={ADMIN_API_KEYS_COPY.title}
				description={ADMIN_API_KEYS_COPY.description}
			/>
			<Panel>
				<PanelToolbar>
					<AdminApiKeysFilterBar
						emailInput={emailInput}
						emailError={emailError}
						status={filters.status}
						canClear={hasFilters}
						onEmailChange={setEmail}
						onStatusChange={setStatus}
						onClearFilters={clearFilters}
					/>
				</PanelToolbar>
				<section
					aria-labelledby={REVOKE_HEADING_ID}
					className="flex flex-col gap-3 border-b border-border px-4 py-3"
				>
					<div className="flex flex-col gap-0.5">
						<H2 id={REVOKE_HEADING_ID}>{ADMIN_API_KEYS_COPY.revokeHeading}</H2>
						<Text size="xs" variant="secondary">
							{revokeTarget === null
								? ADMIN_API_KEYS_COPY.revokeBlockedByEmail
								: revokeTarget.kind === 'account'
									? ADMIN_API_KEYS_COPY.revokeDescriptionAccount
									: ADMIN_API_KEYS_COPY.revokeDescriptionEveryAccount}
						</Text>
					</div>
					{revokeTarget === null ? null : (
						<AdminRevokeApiKeys target={revokeTarget} />
					)}
				</section>
				{isEmailInvalid ? (
					<EmailFilterNotValid onClearFilters={clearFilters} />
				) : (
					<AdminApiKeysTable
						query={JSON.stringify(filters)}
						apiKeys={list.apiKeys}
						hasMore={list.hasMore}
						isLoading={list.isLoading}
						isLoadingMore={list.isLoadingMore}
						isRefreshing={list.isRefreshing}
						error={list.error}
						emptyState={
							hasFilters ? (
								<NoMatchingApiKeys onClearFilters={clearFilters} />
							) : (
								<NoApiKeysYet />
							)
						}
						onLoadMore={list.loadMore}
						onRetry={list.refetch}
					/>
				)}
			</Panel>
		</>
	);
}
