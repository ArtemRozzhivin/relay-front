// No page may be framed: a hidden frame could be clicked into signing out everywhere or revoking a key.
export const SECURITY_HEADERS = [
	{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
	{ key: 'X-Frame-Options', value: 'DENY' },
] as const;
