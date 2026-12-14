'use client';

import { parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';

import type { RevokeTarget } from '@/features/admin-revoke-api-keys';

import type {
	AdminApiKeyStatus,
	GetAdminApiKeysFilters,
} from '@/entities/api-key';

import { ADMIN_API_KEY_STATUSES } from '../config';
import { type EmailFilter, parseEmailFilter } from '../lib';

const ADMIN_API_KEYS_FILTER_PARSERS = {
	// Read as text, not parsed away: a mistyped address must not quietly turn into "every account".
	email: parseAsString,
	status: parseAsStringLiteral(ADMIN_API_KEY_STATUSES),
};

interface UseAdminApiKeysFiltersReturn {
	filters: GetAdminApiKeysFilters;
	emailInput: string;
	emailError: string | null;
	revokeTarget: RevokeTarget | null;
	hasFilters: boolean;
	setEmail: (email: string | null) => void;
	setStatus: (status: AdminApiKeyStatus | null) => void;
	clearFilters: () => void;
}

function revokeTargetOf(emailFilter: EmailFilter): RevokeTarget | null {
	switch (emailFilter.kind) {
		case 'none':
			return { kind: 'every-account' };
		case 'valid':
			return { kind: 'account', email: emailFilter.email };
		case 'invalid':
			return null;
	}
}

export function useAdminApiKeysFilters(): UseAdminApiKeysFiltersReturn {
	const [{ email: rawEmail, status }, setFilters] = useQueryStates(
		ADMIN_API_KEYS_FILTER_PARSERS,
	);
	const emailFilter = parseEmailFilter(rawEmail);

	return {
		filters: {
			email: emailFilter.kind === 'valid' ? emailFilter.email : undefined,
			status: status ?? undefined,
		},
		emailInput: rawEmail ?? '',
		emailError: emailFilter.kind === 'invalid' ? emailFilter.message : null,
		revokeTarget: revokeTargetOf(emailFilter),
		hasFilters: rawEmail !== null || status !== null,
		setEmail: (next) => {
			void setFilters({ email: next });
		},
		setStatus: (next) => {
			void setFilters({ status: next });
		},
		clearFilters: () => {
			void setFilters(null);
		},
	};
}
