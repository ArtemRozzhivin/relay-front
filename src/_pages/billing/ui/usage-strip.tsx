import type { JSX } from 'react';

import { cn, formatCount } from '@/shared/lib';
import { Progress, Text } from '@/shared/ui';

import { BILLING_COPY as COPY, usageAmount } from '../config';
import type { UsageMeterView } from '../lib';

function UsageFigure({ meter }: { meter: UsageMeterView }): JSX.Element {
	const { label, used, limit, resetsOn, upgradeHint } = meter;
	const isOver = used > limit;
	const amount = usageAmount(used, limit);

	return (
		<li className="flex min-w-0 flex-col gap-2 px-4 py-4">
			<Text as="span" size="xs" variant="secondary">
				{label}
			</Text>
			<Text
				as="span"
				size="xl"
				className={cn(
					'font-semibold tabular-nums',
					isOver && 'text-destructive-text',
				)}
			>
				{formatCount(used)}
				<Text
					as="span"
					variant="secondary"
					className="font-normal"
				>{` of ${formatCount(limit)}`}</Text>
			</Text>
			<Progress
				aria-label={label}
				value={Math.min(used, limit)}
				max={limit}
				tone={isOver ? 'failed' : 'primary'}
				getValueLabel={() => amount}
			/>
			{isOver ? (
				<Text as="span" size="xs" className="text-destructive-text">
					{COPY.overLimit}
				</Text>
			) : null}
			{resetsOn ? (
				<Text as="span" size="xs" variant="secondary">
					{resetsOn}
				</Text>
			) : null}
			{upgradeHint ? (
				<Text as="span" size="xs">
					{upgradeHint}
				</Text>
			) : null}
		</li>
	);
}

export function UsageStrip({
	meters,
}: {
	meters: readonly UsageMeterView[];
}): JSX.Element {
	return (
		<ul
			aria-label={COPY.usage}
			className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0"
		>
			{meters.map((meter) => (
				<UsageFigure key={meter.key} meter={meter} />
			))}
		</ul>
	);
}
