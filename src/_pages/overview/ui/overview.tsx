import type { JSX } from 'react';
import Link from 'next/link';
import { Package, Upload } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, Container, H1, H2 } from '@/shared/ui';

const QUICK_ACTIONS_HEADING_ID = 'overview-quick-actions';

export function OverviewPage(): JSX.Element {
	return (
		<main className="py-10">
			<Container className="flex flex-col gap-8">
				<H1 className="text-3xl">Overview</H1>
				<section
					aria-labelledby={QUICK_ACTIONS_HEADING_ID}
					className="flex flex-col gap-3"
				>
					<H2 id={QUICK_ACTIONS_HEADING_ID} className="text-xl">
						Quick actions
					</H2>
					<div className="flex flex-wrap gap-3">
						<Button asChild>
							<Link href={ROUTING_PATH.IMPORTS.NEW}>
								<Upload aria-hidden="true" />
								New import
							</Link>
						</Button>
						<Button asChild variant="outline" color="secondary">
							<Link href={ROUTING_PATH.PRODUCTS}>
								<Package aria-hidden="true" />
								Products
							</Link>
						</Button>
					</div>
				</section>
			</Container>
		</main>
	);
}
