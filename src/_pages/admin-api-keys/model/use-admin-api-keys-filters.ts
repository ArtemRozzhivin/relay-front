'use client';

import { parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';

import type { RevokeTarget } from '@/features/admin-revoke-api-keys';

import type {
	AdminApiKeyStatus,
	GetAdminApiKeysFilters,
} from '@/entities/api-key';

import { emailSchema } from '@/shared/lib';

import { ADMIN_API_KEY_STATUSES } from '../config';

const ADMIN_API_KEYS_FILTER_PARSERS = {
	// Read as text, not parsed away: a mistyped address must not quietly turn into "every account".
	email: parseAsString,
	status: parseAsStringLiteral(ADMIN_API_KEY_STATUSES),
};

interface UseAdminApiKeysFiltersReturn {
	filters: GetAdminApiKeysFilters;
	emailInput: string;
	isEmailInvalid: boolean;
	revokeTarget: RevokeTarget | null;
	hasFilters: boolean;
	setEmail: (email: string | null) => void;
	setStatus: (status: AdminApiKeyStatus | null) => void;
	clearFilters: () => void;
}

function readEmail(raw: string | null): {
	email: string | null;
	isInvalid: boolean;
} {
	const text = raw?.trim() ?? '';
	if (text === '') return { email: null, isInvalid: false };

	const parsed = emailSchema.safeParse(text);
	return parsed.success
		? { email: parsed.data, isInvalid: false }
		: { email: null, isInvalid: true };
}

export function useAdminApiKeysFilters(): UseAdminApiKeysFiltersReturn {
	const [{ email: rawEmail, status }, setFilters] = useQueryStates(
		ADMIN_API_KEYS_FILTER_PARSERS,
	);
	const { email, isInvalid } = readEmail(rawEmail);

	return {
		filters: { email: email ?? undefined, status: status ?? undefined },
		emailInput: rawEmail ?? '',
		isEmailInvalid: isInvalid,
		revokeTarget: isInvalid
			? null
			: email === null
				? { kind: 'every-account' }
				: { kind: 'account', email },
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
