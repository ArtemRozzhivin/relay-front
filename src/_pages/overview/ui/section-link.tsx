import type { JSX, ReactNode } from 'react';

import { TextLink } from '@/shared/ui';

type SectionLinkProps = {
	href: string;
	children: ReactNode;
};

export function SectionLink({ href, children }: SectionLinkProps): JSX.Element {
	return (
		<TextLink href={href} underline="hover" className="text-body-sm">
			{children}
		</TextLink>
	);
}
