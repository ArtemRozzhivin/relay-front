import type { JSX } from 'react';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';
import { PageShell, TextLink } from '@/shared/ui';

export function NotFoundContent(): JSX.Element {
	return (
		<PageShell
			title={PAGE_TITLES.NOT_FOUND}
			description="The page you're looking for doesn't exist, or it was moved."
		>
			<TextLink href={ROUTING_PATH.HOME} className="self-start">
				Back to {PAGE_TITLES.HOME}
			</TextLink>
		</PageShell>
	);
}
