import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import { formatDateTime } from '../lib';

type FactProps = {
	label: string;
	children: ReactNode;
	className?: string;
};

export function Fact({ label, children, className }: FactProps): JSX.Element {
	return (
		<div className={cn('flex min-w-0 flex-col gap-0.5', className)}>
			<dt>
				<Text as="span" size="xs" variant="secondary">
					{label}
				</Text>
			</dt>
			<dd>
				<Text as="div" className="font-medium break-words tabular-nums">
					{children}
				</Text>
			</dd>
		</div>
	);
}

export function DateTime({ iso }: { iso: string }): JSX.Element {
	return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}

export const LINK_CLASS_NAME =
	'font-medium text-primary-text underline-offset-4 hover:underline';
