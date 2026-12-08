import type { JSX } from 'react';
import Link from 'next/link';
import { Package, Upload } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button } from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { OverviewSection } from './overview-section';

const HEADING_ID = 'overview-quick-actions';

type QuickActionsProps = {
	className?: string;
};

export function QuickActions({ className }: QuickActionsProps): JSX.Element {
	return (
		<OverviewSection
			headingId={HEADING_ID}
			title={COPY.quickActions}
			className={className}
		>
			<div className="flex flex-wrap gap-3">
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						<Upload aria-hidden="true" />
						{COPY.newImport}
					</Link>
				</Button>
				<Button asChild variant="outline" color="secondary">
					<Link href={ROUTING_PATH.PRODUCTS}>
						<Package aria-hidden="true" />
						{COPY.products}
					</Link>
				</Button>
			</div>
		</OverviewSection>
	);
}
