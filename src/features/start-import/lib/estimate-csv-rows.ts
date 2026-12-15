const QUOTE = 0x22;
const CR = 0x0d;
const LF = 0x0a;
const SPACE = 0x20;
const TAB = 0x09;

// Counts as the API's parser does: a line break inside quotes ends no row, and a blank line is none.
export function estimateCsvRows(
	bytes: Uint8Array,
	from: number,
	isWholeFile: boolean,
	fileSize: number,
): number | null {
	let rows = 0;
	let quoted = false;
	let hasContent = false;
	let countedTo = from;

	for (let index = from; index < bytes.length; index += 1) {
		const byte = bytes[index];
		if (quoted) {
			if (byte === QUOTE) quoted = false;
		} else if (byte === QUOTE) {
			quoted = true;
			hasContent = true;
		} else if (byte === CR || byte === LF) {
			if (hasContent) rows += 1;
			hasContent = false;
			countedTo = index + 1;
		} else if (byte !== SPACE && byte !== TAB) {
			hasContent = true;
		}
	}

	if (isWholeFile) return hasContent ? rows + 1 : rows;
	if (rows === 0) return null;

	// The rest of the file is never read in the browser: its rows are taken to be as long as these.
	return Math.round((rows * (fileSize - from)) / (countedTo - from));
}
