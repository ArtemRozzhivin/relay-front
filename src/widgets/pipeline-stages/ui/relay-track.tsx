'use client';

import type { JSX } from 'react';
import { cva } from 'class-variance-authority';

import type { Job } from '@/entities/job';
import type { Pipeline } from '@/entities/pipeline';

import { cn } from '@/shared/lib';
import {
	Skeleton,
	Text,
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/shared/ui';

import { PIPELINE_STAGES_COPY as COPY } from '../config';
import {
	derivePipelineStages,
	isSkipped,
	type PipelineStageState,
	type RelayTrackModel,
	relayTrackOf,
	strongestSegment,
	TRACK_ORDER,
	type TrackSegmentState,
	type TrackStop,
} from '../lib';

export type RelayTrackSize = 'full' | 'mini';

const nodeVariants = cva('', {
	variants: {
		state: {
			waiting: 'fill-card stroke-control-border',
			running: 'fill-signal stroke-signal-text',
			done: 'fill-success-text',
			'done-with-errors': 'fill-success-text',
			failed: 'fill-destructive-text',
			cancelled: 'fill-muted-foreground',
			'nothing-to-do': 'fill-card stroke-control-border',
			'not-started': 'fill-card stroke-control-border',
		} satisfies Record<PipelineStageState, string>,
	},
});

const segmentVariants = cva('fill-none', {
	variants: {
		state: {
			done: 'stroke-muted-foreground',
			moving: 'stroke-signal',
			pending: 'stroke-control-border',
		} satisfies Record<TrackSegmentState, string>,
	},
});

// Waiting and skipped nodes are rings. The running one gets an edge: amber alone is under 3:1 on a
// white card.
const RINGS: Partial<Record<PipelineStageState, number>> = {
	waiting: 1.5,
	'nothing-to-do': 1.5,
	'not-started': 1.5,
	running: 1,
};

// Drawn for a 16 px node centred on 0,0, in the surface's colour, so they read as cut out of it.
const GLYPHS: Partial<Record<PipelineStageState, string>> = {
	done: 'M-3.4 0.2-1.1 2.5 3.5-2.2',
	'done-with-errors': 'M0-3.4V0.3M0 3v0.1',
	failed: 'M-2.6-2.6 2.6 2.6M2.6-2.6-2.6 2.6',
	cancelled: 'M-3 0H3',
};

type MarkProps = { state: PipelineStageState; radius: number };

function Dot({ state, radius }: MarkProps): JSX.Element {
	const ring = RINGS[state];

	return (
		<>
			<circle
				r={ring === undefined ? radius : radius - ring / 2}
				strokeWidth={ring}
				strokeDasharray={isSkipped(state) ? '2 2' : undefined}
				className={nodeVariants({ state })}
			/>
			{state === 'done-with-errors' ? (
				// Half done, half failed: an orange dot would read as amber, which means moving.
				<path
					d={`M0-${radius}A${radius} ${radius} 0 0 1 0 ${radius}Z`}
					className="fill-destructive-text"
				/>
			) : null}
		</>
	);
}

function FullMark({ state, radius }: MarkProps): JSX.Element {
	const glyph = GLYPHS[state];

	return (
		<>
			<Dot state={state} radius={radius} />
			{glyph === undefined ? null : (
				<path
					d={glyph}
					strokeWidth={1.75}
					strokeLinecap="round"
					strokeLinejoin="round"
					className="fill-none stroke-card"
				/>
			)}
		</>
	);
}

// A glyph cut out of an 8 px dot can't be made out, so at mini size the outcome is the node's shape.
function MiniMark({ state, radius }: MarkProps): JSX.Element {
	switch (state) {
		case 'failed': {
			const arm = radius * 0.75;
			return (
				<>
					<circle r={radius} className="fill-card" />
					<path
						d={`M${-arm} ${-arm} ${arm} ${arm}M${arm} ${-arm} ${-arm} ${arm}`}
						strokeWidth={2}
						strokeLinecap="round"
						className="fill-none stroke-destructive-text"
					/>
				</>
			);
		}
		case 'cancelled': {
			const half = radius * 0.85;
			return (
				<rect
					x={-half}
					y={-half}
					width={half * 2}
					height={half * 2}
					rx={0.75}
					className="fill-muted-foreground"
				/>
			);
		}
		case 'done-with-errors':
			return (
				<>
					<Dot state={state} radius={radius} />
					<path
						d={`M0-${radius}V${radius}`}
						strokeWidth={1.5}
						className="stroke-card"
					/>
				</>
			);
		default:
			return <Dot state={state} radius={radius} />;
	}
}

type NodeProps = {
	stop: TrackStop;
	radius: number;
	size: RelayTrackSize;
};

function TrackNode({ stop, radius, size }: NodeProps): JSX.Element {
	const { state } = stop;

	return (
		<g data-node={state}>
			{state === 'running' ? (
				// Keyed on the status, so the pulse plays again each time the stage moves on, then rests.
				<circle
					key={stop.status}
					r={radius}
					className="origin-center fill-signal transform-fill motion-safe:animate-track-pulse"
				/>
			) : null}
			{size === 'mini' ? (
				<MiniMark state={state} radius={radius} />
			) : (
				<FullMark state={state} radius={radius} />
			)}
		</g>
	);
}

const SEGMENT_ORDER: readonly TrackSegmentState[] = [
	'pending',
	'done',
	'moving',
];

type SegmentPath = { key: string; d: string; state: TrackSegmentState };

// Moving work is drawn last, so a dashed line beside it never crosses over the amber.
function Segments({
	paths,
	width,
}: {
	paths: readonly SegmentPath[];
	width: number;
}): JSX.Element {
	const ordered = [...paths].sort(
		(a, b) => SEGMENT_ORDER.indexOf(a.state) - SEGMENT_ORDER.indexOf(b.state),
	);

	return (
		<>
			{ordered.map(({ key, d, state }) => (
				<path
					key={key}
					d={d}
					data-segment={state}
					strokeWidth={width}
					strokeDasharray={state === 'pending' ? '3 3' : undefined}
					strokeLinecap={state === 'pending' ? 'butt' : 'round'}
					className={segmentVariants({ state })}
				/>
			))}
		</>
	);
}

function StraightSegment({
	state,
	y,
	from = '0',
	to = '100%',
}: {
	state: TrackSegmentState;
	y: number;
	from?: string;
	to?: string;
}): JSX.Element {
	return (
		<line
			x1={from}
			x2={to}
			y1={y}
			y2={y}
			data-segment={state}
			strokeWidth={2}
			strokeDasharray={state === 'pending' ? '3 3' : undefined}
			className={segmentVariants({ state })}
		/>
	);
}

const FULL_GRID_CLASS_NAME = 'grid grid-cols-3 gap-x-3 gap-y-1.5';

const BAND_CLASS_NAME = 'col-span-3 row-start-2 flex h-10';

// Full size: a 40 px band, the lanes 24 px apart, the split and the merge drawn as the logo's curve.
const FULL = {
	height: 40,
	mid: 20,
	upper: 8,
	lower: 32,
	radius: 8,
	curve: 48,
};

function FullDrawing({ track }: { track: RelayTrackModel }): JSX.Element {
	const { stops, segments } = track;
	const { height, mid, upper, lower, radius, curve } = FULL;
	const node = (stop: TrackStop) => (
		<TrackNode stop={stop} radius={radius} size="full" />
	);
	const end = radius * 2;

	return (
		<div aria-hidden="true" className={BAND_CLASS_NAME}>
			<svg width={end} height={height} className="shrink-0 overflow-visible">
				<g transform={`translate(${radius} ${mid})`}>{node(stops.import)}</g>
			</svg>
			<svg className="h-10 min-w-4 flex-1">
				<StraightSegment
					state={strongestSegment(
						segments.importToEnrich,
						segments.importToImages,
					)}
					y={mid}
				/>
			</svg>
			<svg width={curve} height={height} className="shrink-0">
				<Segments
					width={2}
					paths={[
						{
							key: 'enrich',
							d: `M0 ${mid}C${curve / 2} ${mid} ${curve / 2} ${upper} ${curve} ${upper}`,
							state: segments.importToEnrich,
						},
						{
							key: 'images',
							d: `M0 ${mid}C${curve / 2} ${mid} ${curve / 2} ${lower} ${curve} ${lower}`,
							state: segments.importToImages,
						},
					]}
				/>
			</svg>
			<svg className="h-10 min-w-16 flex-2 overflow-visible">
				<StraightSegment state={segments.importToEnrich} y={upper} to="50%" />
				<StraightSegment
					state={segments.enrichToSummary}
					y={upper}
					from="50%"
				/>
				<StraightSegment state={segments.importToImages} y={lower} to="50%" />
				<StraightSegment
					state={segments.imagesToSummary}
					y={lower}
					from="50%"
				/>
				<svg x="50%" y={upper} overflow="visible">
					{node(stops.enrich)}
				</svg>
				<svg x="50%" y={lower} overflow="visible">
					{node(stops.images)}
				</svg>
			</svg>
			<svg width={curve} height={height} className="shrink-0">
				<Segments
					width={2}
					paths={[
						{
							key: 'enrich',
							d: `M0 ${upper}C${curve / 2} ${upper} ${curve / 2} ${mid} ${curve} ${mid}`,
							state: segments.enrichToSummary,
						},
						{
							key: 'images',
							d: `M0 ${lower}C${curve / 2} ${lower} ${curve / 2} ${mid} ${curve} ${mid}`,
							state: segments.imagesToSummary,
						},
					]}
				/>
			</svg>
			<svg className="h-10 min-w-4 flex-1">
				<StraightSegment
					state={strongestSegment(
						segments.enrichToSummary,
						segments.imagesToSummary,
					)}
					y={mid}
				/>
			</svg>
			<svg width={end} height={height} className="shrink-0 overflow-visible">
				<g transform={`translate(${radius} ${mid})`}>{node(stops.summary)}</g>
			</svg>
		</div>
	);
}

const STATUS_TONES: Partial<Record<PipelineStageState, string>> = {
	running: 'text-signal-text',
	failed: 'text-destructive-text',
};

function StopLabel({
	stop,
	className,
}: {
	stop: TrackStop;
	className: string;
}): JSX.Element {
	// Stacked on a phone, where three labels share one row; side by side once there is room.
	return (
		<div
			role="listitem"
			data-stage={stop.key}
			className={cn(
				'flex min-w-0 flex-col sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-1.5',
				className,
			)}
		>
			<Text as="span" className="font-medium">
				{stop.title}
			</Text>
			<Text
				as="span"
				size="xs"
				className={cn(
					'tabular-nums',
					STATUS_TONES[stop.state] ?? 'text-muted-foreground',
				)}
			>
				{stop.status}
			</Text>
		</div>
	);
}

function FullTrack({
	track,
	className,
}: {
	track: RelayTrackModel;
	className?: string;
}): JSX.Element {
	const { stops } = track;

	// Labels sit above the upper lane and under the rest; the list keeps the stages' own order.
	return (
		<div
			role="list"
			aria-label={COPY.listLabel}
			data-size="full"
			className={cn(FULL_GRID_CLASS_NAME, className)}
		>
			<StopLabel
				stop={stops.import}
				className="col-start-1 row-start-3 items-start text-left sm:justify-start"
			/>
			<StopLabel
				stop={stops.enrich}
				className="col-span-3 row-start-1 items-center text-center sm:justify-center"
			/>
			<StopLabel
				stop={stops.images}
				className="col-start-2 row-start-3 items-center text-center sm:justify-center"
			/>
			<StopLabel
				stop={stops.summary}
				className="col-start-3 row-start-3 items-end text-right sm:justify-end"
			/>
			<FullDrawing track={track} />
		</div>
	);
}

// Mini: the same drawing in 72 × 24, the lane nodes at the curves' crests, as in the logo.
const MINI = {
	width: 72,
	height: 24,
	radius: 4,
	start: 5,
	centre: 36,
	end: 67,
	mid: 12,
	upper: 5,
	lower: 19,
	pull: 14,
};

function MiniTrack({
	track,
	className,
}: {
	track: RelayTrackModel;
	className?: string;
}): JSX.Element {
	const { stops, segments, label } = track;
	const { width, height, radius, start, centre, end, mid, upper, lower, pull } =
		MINI;
	const node = (stop: TrackStop, x: number, y: number) => (
		<g transform={`translate(${x} ${y})`}>
			<TrackNode stop={stop} radius={radius} size="mini" />
		</g>
	);

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<span
					role="img"
					aria-label={label}
					// The tooltip repeats the name: described by it too, the stages would be read twice.
					aria-describedby={undefined}
					tabIndex={0}
					data-size="mini"
					className={cn('inline-flex shrink-0 rounded-sm', className)}
				>
					<svg
						aria-hidden="true"
						width={width}
						height={height}
						viewBox={`0 0 ${width} ${height}`}
						className="overflow-visible"
					>
						<Segments
							width={1.5}
							paths={[
								{
									key: 'import-enrich',
									d: `M${start} ${mid}C${start + pull} ${mid} ${centre - pull} ${upper} ${centre} ${upper}`,
									state: segments.importToEnrich,
								},
								{
									key: 'import-images',
									d: `M${start} ${mid}C${start + pull} ${mid} ${centre - pull} ${lower} ${centre} ${lower}`,
									state: segments.importToImages,
								},
								{
									key: 'enrich-summary',
									d: `M${centre} ${upper}C${centre + pull} ${upper} ${end - pull} ${mid} ${end} ${mid}`,
									state: segments.enrichToSummary,
								},
								{
									key: 'images-summary',
									d: `M${centre} ${lower}C${centre + pull} ${lower} ${end - pull} ${mid} ${end} ${mid}`,
									state: segments.imagesToSummary,
								},
							]}
						/>
						{node(stops.import, start, mid)}
						{node(stops.enrich, centre, upper)}
						{node(stops.images, centre, lower)}
						{node(stops.summary, end, mid)}
					</svg>
				</span>
			</TooltipTrigger>
			<TooltipContent className="flex-col items-start gap-0.5">
				{TRACK_ORDER.map((key) => (
					<span key={key}>
						<span className="font-medium">{stops[key].title}</span>{' '}
						{stops[key].fullStatus}
					</span>
				))}
			</TooltipContent>
		</Tooltip>
	);
}

type RelayTrackProps = {
	pipeline: Pipeline;
	importJob?: Job | null;
	size?: RelayTrackSize;
	className?: string;
};

export function RelayTrack({
	pipeline,
	importJob,
	size = 'full',
	className,
}: RelayTrackProps): JSX.Element {
	const track = relayTrackOf(derivePipelineStages(pipeline, importJob));

	return size === 'mini' ? (
		<MiniTrack track={track} className={className} />
	) : (
		<FullTrack track={track} className={className} />
	);
}

// The full track's rows: the upper lane's label, the band, the three labels under it, each label
// stacked on a phone.
export function RelayTrackSkeleton({
	className,
}: {
	className?: string;
}): JSX.Element {
	return (
		<div aria-hidden="true" className={cn(FULL_GRID_CLASS_NAME, className)}>
			<Skeleton className="col-span-3 h-9.5 w-32 justify-self-center sm:h-5" />
			<div className={cn(BAND_CLASS_NAME, 'items-center')}>
				<Skeleton className="h-0.5 w-full" />
			</div>
			<Skeleton className="h-9.5 w-16 sm:h-5 sm:w-24" />
			<Skeleton className="h-9.5 w-16 justify-self-center sm:h-5 sm:w-24" />
			<Skeleton className="h-9.5 w-16 justify-self-end sm:h-5 sm:w-28" />
		</div>
	);
}
