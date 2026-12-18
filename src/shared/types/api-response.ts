export type ApiSuccessResponse<TData> = {
	success: true;
	data: TData;
	requestId: string;
};

export type ApiError = {
	code: string;
	message: string;
	details?: string[];
};

export type ApiErrorResponse = {
	success: false;
	error: ApiError;
	requestId: string;
};

export type Page<TItem> = {
	items: TItem[];
	nextCursor: string | null;
};

export type PageWithTotal<TItem> = Page<TItem> & { total: number };
