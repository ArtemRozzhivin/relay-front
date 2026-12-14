import type { ImportChoice } from '../model';

// A module of its own: the Imports page imports it, and shouldn't bundle the flow's copy with it.
export const IMPORT_CHOICE_LABELS = {
	pipeline: 'Import and enrich',
	'import-only': 'Import only',
} as const satisfies Record<ImportChoice, string>;
