import type { JSX } from 'react';

import { cn } from '@/shared/lib';

// The logo's lane, drawn the relay track's way: fixed curves, so only the straight runs stretch.
const BAND = {
	mid: 48,
	upper: 6,
	lower: 90,
	curve: 112,
	node: 7,
	stroke: 2,
} as const;

const LINE = 'fill-none stroke-primary';

function Run({
	ys,
	className,
}: {
	ys: readonly number[];
	className: string;
}): JSX.Element {
	return (
		<svg className={cn('h-24', className)}>
			{ys.map((y) => (
				<line
					key={y}
					x1="0"
					x2="100%"
					y1={y}
					y2={y}
					strokeWidth={BAND.stroke}
					className={LINE}
				/>
			))}
		</svg>
	);
}

function Bend({ to }: { to: 'lanes' | 'merge' }): JSX.Element {
	const { mid, upper, lower, curve } = BAND;
	const half = curve / 2;
	const paths =
		to === 'lanes'
			? [upper, lower].map(
					(y) => `M0 ${mid}C${half} ${mid} ${half} ${y} ${curve} ${y}`,
				)
			: [upper, lower].map(
					(y) => `M0 ${y}C${half} ${y} ${half} ${mid} ${curve} ${mid}`,
				);

	return (
		<svg width={curve} className="h-24 shrink-0">
			{paths.map((d) => (
				<path key={d} d={d} strokeWidth={BAND.stroke} className={LINE} />
			))}
		</svg>
	);
}

function Node({ className }: { className: string }): JSX.Element {
	const size = BAND.node * 2;

	return (
		<svg width={size} className="h-24 shrink-0">
			<circle
				cx={BAND.node}
				cy={BAND.mid}
				r={BAND.node}
				className={className}
			/>
		</svg>
	);
}

export function RelayMotif({ className }: { className?: string }): JSX.Element {
	return (
		<div aria-hidden="true" className={cn('flex h-24', className)}>
			<Node className="fill-primary" />
			<Run ys={[BAND.mid]} className="min-w-6 flex-1" />
			<Bend to="lanes" />
			<Run ys={[BAND.upper, BAND.lower]} className="min-w-12 flex-2" />
			<Bend to="merge" />
			<Run ys={[BAND.mid]} className="min-w-6 flex-1" />
			<Node className="fill-signal" />
		</div>
	);
}
