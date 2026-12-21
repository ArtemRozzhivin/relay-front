export function readSessionJson(key: string): unknown {
	try {
		return JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}

export function writeSessionJson(key: string, value: unknown): void {
	try {
		if (value === null) window.sessionStorage.removeItem(key);
		else window.sessionStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Private mode or a full quota: the value then lives in the page's memory alone.
	}
}
