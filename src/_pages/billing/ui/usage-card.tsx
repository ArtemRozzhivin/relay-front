import type { JSX } from 'react';

import { type Billing, UsageMeter } from '@/entities/billing';

import { SectionCard, Text } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { usageMeters, type UsageMeterView } from '../lib';

const USAGE_HEADING_ID = 'billing-usage-heading';

function MeterNote({
	resetsOn,
	upgradeHint,
}: Pick<UsageMeterView, 'resetsOn' | 'upgradeHint'>): JSX.Element | null {
	if (resetsOn === null && upgradeHint === null) return null;

	return (
		<div className="flex flex-col gap-1">
			{resetsOn ? (
				<Text size="xs" variant="secondary">
					{resetsOn}
				</Text>
			) : null}
			{upgradeHint ? <Text size="xs">{upgradeHint}</Text> : null}
		</div>
	);
}

export function UsageCard({ billing }: { billing: Billing }): JSX.Element {
	return (
		<SectionCard
			headingId={USAGE_HEADING_ID}
			title={COPY.usage}
			contentClassName="gap-6"
		>
			{usageMeters(billing).map((meter) => (
				<UsageMeter
					key={meter.key}
					label={meter.label}
					used={meter.used}
					limit={meter.limit}
					note={
						<MeterNote
							resetsOn={meter.resetsOn}
							upgradeHint={meter.upgradeHint}
						/>
					}
				/>
			))}
		</SectionCard>
	);
}
