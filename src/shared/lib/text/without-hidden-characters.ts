// U+200D stays out of the list: it joins emoji sequences.
const HIDDEN_CHARACTERS =
	/[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069\u200E\u200F\u200B\u200C\u2060\uFEFF]/gu;

export function withoutHiddenCharacters(text: string): string {
	return text.replace(HIDDEN_CHARACTERS, '');
}
