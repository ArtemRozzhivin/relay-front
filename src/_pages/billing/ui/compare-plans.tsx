import type { JSX } from 'react';

import { type Billing, PLAN_NAMES } from '@/entities/billing';

import { formatCount } from '@/shared/lib';
import {
	Panel,
	PanelHeader,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	Text,
} from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { planComparison } from '../lib';

const COMPARE_HEADING_ID = 'billing-compare-heading';

function PlanHead({ name, note }: { name: string; note: string }): JSX.Element {
	return (
		<TableHead className="h-auto w-1/4 py-2.5">
			<span className="flex flex-col">
				<Text as="span" className="font-semibold">
					{name}
				</Text>
				<span>{note}</span>
			</span>
		</TableHead>
	);
}

export function ComparePlans({ billing }: { billing: Billing }): JSX.Element {
	return (
		<Panel as="section" aria-labelledby={COMPARE_HEADING_ID}>
			<PanelHeader
				headingId={COMPARE_HEADING_ID}
				title={COPY.compare}
				description={COPY.compareDescription}
			/>
			<Table
				aria-label={COPY.compareTable}
				scrollRegionLabel={COPY.compareTable}
			>
				<TableHeader>
					<TableRow>
						<TableHead>{COPY.compareLimit}</TableHead>
						<PlanHead name={PLAN_NAMES[billing.plan]} note={COPY.yourPlan} />
						<PlanHead name={PLAN_NAMES.PRO} note={COPY.proPrice} />
					</TableRow>
				</TableHeader>
				<TableBody>
					{planComparison(billing).map((row) => (
						<TableRow key={row.key} className="hover:bg-transparent">
							<TableHead
								scope="row"
								className="h-11 py-2 text-body-sm font-normal text-foreground"
							>
								{row.label}
							</TableHead>
							<TableCell className="text-muted-foreground">
								{formatCount(row.current)}
							</TableCell>
							<TableCell className="font-semibold">
								{formatCount(row.pro)}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</Panel>
	);
}
