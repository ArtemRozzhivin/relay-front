import type { JSX, ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { Button } from '@/shared/ui';

type SectionLinkProps = {
	href: string;
	children: ReactNode;
};

export function SectionLink({ href, children }: SectionLinkProps): JSX.Element {
	return (
		<Button asChild variant="link" size="sm">
			<Link href={href}>
				{children}
				<ArrowRight aria-hidden="true" />
			</Link>
		</Button>
	);
}
