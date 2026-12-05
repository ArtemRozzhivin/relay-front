import type { ApiSuccessResponse } from '@/shared/types';

/** A download link for an import's bad rows, valid 5 minutes: ask on click, then navigate. */
export type ErrorReportLink = {
	url: string;
	expiresAt: string;
};

/**
 * `GET /jobs/:id/error-report`. `404 ERROR_REPORT_NOT_FOUND` when the job isn't
 * a succeeded `import.csv` with invalid rows, or its report expired (7 days).
 */
export type GetErrorReportResponse = ApiSuccessResponse<ErrorReportLink>;
