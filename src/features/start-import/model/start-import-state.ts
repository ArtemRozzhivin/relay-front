import type { CheckedCsv, CsvProblem, StartImportFailure } from '../lib';

export type ImportChoice = 'pipeline' | 'import-only';

export type ChooseProblem = CsvProblem | { kind: 'several-files' };

type Checked = { file: File; csv: CheckedCsv };

type Attempt = Checked & { choice: ImportChoice; slipRenewed: boolean };

export type StartImportState =
	| { status: 'idle'; problem: ChooseProblem | null }
	| { status: 'checking'; file: File }
	| ({ status: 'checked' } & Checked)
	| ({ status: 'requesting-slip' } & Attempt)
	| ({ status: 'uploading'; percent: number } & Attempt)
	| ({ status: 'submitting' } & Attempt)
	| ({ status: 'done'; href: string } & Attempt)
	| ({ status: 'failed'; canRetrySubmit: boolean } & Attempt &
			StartImportFailure);

export type StartImportStatus = StartImportState['status'];
