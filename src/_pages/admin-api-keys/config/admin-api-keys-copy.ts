import type { AdminApiKeyStatus } from '@/entities/api-key';

export const ADMIN_API_KEY_STATUSES = [
	'active',
	'revoked',
] as const satisfies readonly AdminApiKeyStatus[];

export const ADMIN_API_KEY_STATUS_LABELS: Record<AdminApiKeyStatus, string> = {
	active: 'Active',
	revoked: 'Revoked',
};

export const ADMIN_API_KEYS_COPY = {
	title: 'Admin · API keys',
	description:
		"Every account's API keys, newest first. Revoke one account's keys, or every account's after a leak.",
	filters: 'Filters',
	email: 'Owner email',
	emailHint: 'The whole address: an exact match, not a search.',
	applyEmail: 'Filter',
	status: 'Status',
	anyStatus: 'Any status',
	clearFilters: 'Clear filters',
	revokeHeading: 'Revoke in bulk',
	revokeDescriptionAccount:
		'Revokes every active key of the account in the email filter.',
	revokeDescriptionEveryAccount:
		'With no email filter, this revokes the active keys of every account. Set an email above to revoke one account’s keys only.',
	revokeBlockedByEmail:
		'The email filter isn’t a valid address. Fix it or clear it to revoke keys.',
	tableLabel: 'API keys of every account',
	loading: 'Loading API keys…',
	emptyTitle: 'No API keys yet',
	emptyDescription: 'No account has made an API key.',
	noMatchTitle: 'No keys match these filters',
	noMatchDescription: 'Check the email, or clear the filters.',
	invalidEmailTitle: 'The email filter needs a whole address',
	invalidEmailDescription:
		'No keys are listed until the owner email above is a whole, valid address. Fix it, or clear the filters.',
} as const;

const COUNT_FORMAT = new Intl.NumberFormat('en-US');

export function apiKeysShown(count: number, hasMore: boolean): string {
	if (count === 0) return 'No keys to show.';
	const keys = `${COUNT_FORMAT.format(count)} ${count === 1 ? 'key' : 'keys'} shown`;
	return hasMore ? `${keys}, more to load.` : `${keys}.`;
}
