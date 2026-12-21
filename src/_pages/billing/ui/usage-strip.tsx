import type { JSX } from 'react';

import { UsageMeter } from '@/entities/billing';

import { cn } from '@/shared/lib';
import { Skeleton, Text } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { USAGE_METER_KEYS, type UsageMeterView } from '../lib';

const STRIP_CLASS_NAME =
	'grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0';
const CELL_CLASS_NAME = 'min-w-0 p-4';

export function UsageStrip({
	meters,
}: {
	meters: readonly UsageMeterView[];
}): JSX.Element {
	return (
		<ul aria-label={COPY.usage} className={STRIP_CLASS_NAME}>
			{meters.map(({ key, label, used, limit, resetsOn, upgradeHint }) => (
				<li key={key} className={CELL_CLASS_NAME}>
					<UsageMeter
						layout="figure"
						label={label}
						used={used}
						limit={limit}
						note={
							<>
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
							</>
						}
					/>
				</li>
			))}
		</ul>
	);
}

export function UsageStripSkeleton(): JSX.Element {
	return (
		<div className={STRIP_CLASS_NAME}>
			{USAGE_METER_KEYS.map((key) => (
				<div key={key} className={cn(CELL_CLASS_NAME, 'flex flex-col gap-3')}>
					<Skeleton className="h-4 w-36" />
					<Skeleton className="h-6 w-24" />
					<Skeleton className="h-1.5 w-full" />
				</div>
			))}
		</div>
	);
}
