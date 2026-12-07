import type { ApiSuccessResponse } from '@/shared/types';

export type ErrorReportLink = {
	url: string;
	expiresAt: string;
};

export type GetErrorReportResponse = ApiSuccessResponse<ErrorReportLink>;
