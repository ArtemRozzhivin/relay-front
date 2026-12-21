type Point = readonly [x: number, y: number];

// Level at both ends, so the bend meets the straight runs on either side without a kink.
export function laneBendPath(
	from: Point,
	to: Point,
	pull: number = (to[0] - from[0]) / 2,
): string {
	const [x0, y0] = from;
	const [x1, y1] = to;
	return `M${x0} ${y0}C${x0 + pull} ${y0} ${x1 - pull} ${y1} ${x1} ${y1}`;
}
