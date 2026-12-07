import type { ApiKeyScope } from '../model/api-key';

export const API_KEY_SCOPE_LABELS: Record<ApiKeyScope, string> = {
	read: 'Read',
	write: 'Write',
};

export const API_KEY_SCOPE_DESCRIPTIONS: Record<ApiKeyScope, string> = {
	read: 'Read jobs, pipelines and products (the GET requests).',
	write:
		'Start, cancel and retry jobs, start pipelines and get upload slips (the POST requests).',
};

export const API_KEY_NAME_MAX_LENGTH = 100;
