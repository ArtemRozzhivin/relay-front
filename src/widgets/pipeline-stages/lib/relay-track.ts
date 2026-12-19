import { formatCount, nounFor } from '@/shared/lib';

import { PIPELINE_STAGES_COPY as COPY } from '../config/pipeline-stages-copy';
import type {
	DerivedPipelineStages,
	PipelineStage,
	PipelineStageState,
} from './derive-pipeline-stages';

export type TrackSegmentState = 'done' | 'moving' | 'pending';

export type TrackStop = {
	key: PipelineStage['key'];
	title: string;
	state: PipelineStageState;
	status: string;
	fullStatus: string;
};

export type RelayTrackModel = {
	stops: Record<keyof DerivedPipelineStages, TrackStop>;
	segments: {
		importToEnrich: TrackSegmentState;
		importToImages: TrackSegmentState;
		enrichToSummary: TrackSegmentState;
		imagesToSummary: TrackSegmentState;
	};
	label: string;
};

const SKIPPED: readonly PipelineStageState[] = ['nothing-to-do', 'not-started'];

const FINISHED: readonly PipelineStageState[] = [
	'done',
	'done-with-errors',
	'failed',
	'cancelled',
];

const SEGMENT_WEIGHT: Record<TrackSegmentState, number> = {
	pending: 0,
	done: 1,
	moving: 2,
};

// A retrying import is between attempts, still in flight: amber, like its badge.
function nodeState(stage: PipelineStage): PipelineStageState {
	return stage.tone === 'retrying' ? 'running' : stage.state;
}

function shortStatus(stage: PipelineStage): string {
	if (
		(stage.key !== 'enrich' && stage.key !== 'images') ||
		stage.state !== 'running' ||
		stage.counts === null
	) {
		return stage.label;
	}

	const { done, total } = stage.counts;
	return stage.percent === null
		? COPY.trackBatchesSoFar(formatCount(done), nounFor(done, COPY.batchNoun))
		: COPY.trackBatches(
				formatCount(done),
				formatCount(total),
				nounFor(total, COPY.batchNoun),
			);
}

function fullStatus(stage: PipelineStage): string {
	const counted =
		(stage.key === 'enrich' || stage.key === 'images') &&
		stage.counts !== null &&
		stage.detail !== null;
	return counted ? `${stage.label}, ${stage.detail}` : stage.label;
}

function stopOf(stage: PipelineStage): TrackStop {
	return {
		key: stage.key,
		title: stage.title,
		state: nodeState(stage),
		status: shortStatus(stage),
		fullStatus: fullStatus(stage),
	};
}

// A segment carries the work into the stage it ends at, so that stage decides its state.
function segment(from: TrackStop, to: TrackStop): TrackSegmentState {
	if (SKIPPED.includes(from.state) || SKIPPED.includes(to.state)) {
		return 'pending';
	}
	if (to.state === 'running') return 'moving';
	return FINISHED.includes(to.state) ? 'done' : 'pending';
}

export function strongestSegment(
	...segments: TrackSegmentState[]
): TrackSegmentState {
	return segments.reduce((strongest, each) =>
		SEGMENT_WEIGHT[each] > SEGMENT_WEIGHT[strongest] ? each : strongest,
	);
}

export function relayTrackOf(stages: DerivedPipelineStages): RelayTrackModel {
	const stops = {
		import: stopOf(stages.import),
		enrich: stopOf(stages.enrich),
		images: stopOf(stages.images),
		summary: stopOf(stages.summary),
	};

	return {
		stops,
		segments: {
			importToEnrich: segment(stops.import, stops.enrich),
			importToImages: segment(stops.import, stops.images),
			enrichToSummary: segment(stops.enrich, stops.summary),
			imagesToSummary: segment(stops.images, stops.summary),
		},
		label: [stops.import, stops.enrich, stops.images, stops.summary]
			.map((stop) => COPY.trackStopLabel(stop.title, stop.fullStatus))
			.join(' '),
	};
}
