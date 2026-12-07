import type { NextRequest } from 'next/server';

export type BodyText =
	| { kind: 'text'; text: string }
	| { kind: 'too-large' }
	| { kind: 'unreadable' };

// Counts bytes as they arrive, so a body with no Content-Length (chunked) is cut off too.
export async function readBodyText(
	request: NextRequest,
	maxBytes: number,
): Promise<BodyText> {
	if (!request.body) return { kind: 'text', text: '' };

	const reader = request.body.getReader();
	const decoder = new TextDecoder();
	let text = '';
	let size = 0;

	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;

			size += value.byteLength;
			if (size > maxBytes) {
				void reader.cancel().catch(() => undefined);
				return { kind: 'too-large' };
			}
			text += decoder.decode(value, { stream: true });
		}
	} catch {
		return { kind: 'unreadable' };
	}

	return { kind: 'text', text: text + decoder.decode() };
}
