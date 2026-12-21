import { HTTP_STATUS_CODES } from '@/shared/config';
import type { RelayError } from '@/shared/types';

const EXTENDED_FILE_NAME = /(?:^|;)\s*filename\*\s*=\s*UTF-8''([^;\s]+)/i;
const QUOTED_FILE_NAME = /(?:^|;)\s*filename\s*=\s*"((?:[^"\\]|\\.)*)"/i;
const TOKEN_FILE_NAME = /(?:^|;)\s*filename\s*=\s*([^";\s]+)/i;
const CONTROL_CHARACTERS = /\p{Cc}/gu;

// Passed as a request's responseHandler: a failure is still Relay's envelope, read as fetchBaseQuery's own JSON handler reads it.
export async function readFileOrEnvelope(response: Response): Promise<unknown> {
	if (response.ok) return await response.blob();

	const text = await response.text();
	return text.length > 0 ? (JSON.parse(text) as unknown) : null;
}

function decodeExtended(value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	try {
		return decodeURIComponent(value);
	} catch {
		return undefined;
	}
}

export function attachmentFileName(
	header: string | null | undefined,
): string | null {
	if (!header) return null;

	const name =
		decodeExtended(EXTENDED_FILE_NAME.exec(header)?.[1]) ??
		QUOTED_FILE_NAME.exec(header)?.[1]?.replace(/\\(.)/g, '$1') ??
		TOKEN_FILE_NAME.exec(header)?.[1];
	// A name to save under, never a folder to save into.
	const base = name
		?.split(/[/\\]/)
		.at(-1)
		?.replace(CONTROL_CHARACTERS, '')
		.trim();
	return base ? base : null;
}

// The base query reads a body that broke off after a 200 as a parsing failure, kept as an unknown error.
export function isAnswerCutShort(error: RelayError): boolean {
	return error.kind === 'unknown' && error.status === HTTP_STATUS_CODES.OK;
}
