export type UploadSlip = {
	key: string;
	url: string;
	// Send every field as is and before the file, which must go last.
	fields: Record<string, string>;
	expiresAt: string;
	maxBytes: number;
};
