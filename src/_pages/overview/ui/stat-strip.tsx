'use client';

import type { JSX } from 'react';
import Link from 'next/link';

import { cn } from '@/shared/lib';
import {
	ErrorState,
	H2,
	LoadingAnnouncer,
	Panel,
	Skeleton,
	Text,
} from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { type OverviewFigure, useOverviewFigures } from '../model';

const HEADING_ID = 'overview-figures';

function FigureValue({ figure }: { figure: OverviewFigure }): JSX.Element {
	if (figure.state === 'loading') {
		return <Skeleton aria-hidden="true" className="my-0.5 h-7 w-16" />;
	}
	if (figure.state === 'missing') {
		return (
			<Text as="span" size="4xl" variant="secondary" className="leading-8">
				<span aria-hidden="true">—</span>
				<span className="sr-only">{COPY.notAvailable}</span>
			</Text>
		);
	}

	return (
		<span className="flex flex-wrap items-baseline gap-x-1.5">
			<Text
				as="span"
				size="4xl"
				className={cn(
					'leading-8 font-semibold tracking-tight tabular-nums font-stretch-90%',
					figure.tone === 'failed' && 'text-destructive-text',
				)}
			>
				{figure.value}
			</Text>
			{figure.limitText === null ? null : (
				<Text
					as="span"
					size="xs"
					variant="secondary"
					className={cn(
						'tabular-nums',
						figure.tone === 'over' && 'text-destructive-text',
					)}
				>
					{figure.limitText}
				</Text>
			)}
		</span>
	);
}

function FigureNote({
	figure,
}: {
	figure: OverviewFigure;
}): JSX.Element | null {
	const { noteSlot, note, state, tone } = figure;
	if (noteSlot === null) return null;

	const text =
		note === null ? null : (
			<Text
				as="span"
				size="xs"
				variant="secondary"
				className={cn(tone === 'failed' && 'text-destructive-text')}
			>
				{note}
			</Text>
		);

	if ('room' in noteSlot) {
		return (
			<span className="grid *:col-start-1 *:row-start-1">
				<Text as="span" size="xs" aria-hidden="true" className="invisible">
					{noteSlot.room}
				</Text>
				{state === 'loading' ? (
					<Skeleton aria-hidden="true" className="h-4.5 w-28" />
				) : (
					text
				)}
			</span>
		);
	}

	if (state === 'loading') {
		return (
			<Skeleton
				aria-hidden="true"
				className={cn(
					'w-28',
					noteSlot.placeholder === 'phone-lines' ? 'h-9 sm:h-4.5' : 'h-4.5',
				)}
			/>
		);
	}
	return text;
}

function FigureCell({ figure }: { figure: OverviewFigure }): JSX.Element {
	return (
		<Link
			href={figure.href}
			data-figure={figure.key}
			className="flex h-full flex-col gap-1 px-4 py-3 transition-colors hover:bg-accent focus-visible:-outline-offset-2"
		>
			<Text
				as="span"
				size="xs"
				variant="secondary"
				className="flex items-center gap-1.5"
			>
				{figure.tone === 'moving' ? (
					<span aria-hidden="true" className="size-2 rounded-full bg-signal" />
				) : null}
				{figure.label}
			</Text>
			<FigureValue figure={figure} />
			<FigureNote figure={figure} />
		</Link>
	);
}

export function StatStrip(): JSX.Element {
	const { figures, isLoading, error, retryAfterSeconds, retry } =
		useOverviewFigures();

	return (
		<Panel as="section" aria-labelledby={HEADING_ID}>
			<H2 id={HEADING_ID} className="sr-only">
				{COPY.figures}
			</H2>
			{isLoading ? <LoadingAnnouncer label={COPY.loadingFigures} /> : null}
			{/* The gaps let the line colour through, so the dividers hold at two columns and at four. */}
			<ul className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
				{figures.map((figure) => (
					<li key={figure.key} className="bg-card">
						<FigureCell figure={figure} />
					</li>
				))}
			</ul>
			{error === null ? null : (
				<div role="alert" className="border-t border-border px-4 py-3">
					<ErrorState
						size="compact"
						title={COPY.figuresFailed}
						message={error.message}
						requestId={error.requestId}
						retryAfterSeconds={retryAfterSeconds}
						onRetry={retry}
						className="max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3"
					/>
				</div>
			)}
		</Panel>
	);
}
