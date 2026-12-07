import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';

export const DOWNLOAD_ERROR_REPORT_COPY = {
	action: 'Download error report',
	pending: 'Preparing download…',
	expired: resolveErrorCopy(API_ERROR_CODES.ERROR_REPORT_NOT_FOUND),
} as const;
