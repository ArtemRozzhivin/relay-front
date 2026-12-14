export type HeldImageLinks = {
	get: (link: string) => string | undefined;
	hold: (link: string) => void;
	drop: (link: string) => void;
};

export const imagePath = (link: string): string => link.split('?', 1)[0];

// Keyed by path: relay-api stores each picture under its own path and only re-signs it per GET.
export function createHeldImageLinks(maxPaths: number): HeldImageLinks {
	const links = new Map<string, string>();

	return {
		get: (link) => links.get(imagePath(link)),
		hold: (link) => {
			const path = imagePath(link);
			// Re-inserted, so the path held longest without a load is the one evicted.
			links.delete(path);
			links.set(path, link);
			if (links.size <= maxPaths) return;
			const [oldest] = links.keys();
			links.delete(oldest);
		},
		drop: (link) => {
			const path = imagePath(link);
			if (links.get(path) === link) links.delete(path);
		},
	};
}
