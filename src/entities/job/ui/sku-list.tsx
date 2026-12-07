import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

type SkuListProps = {
	skus: readonly string[];
	label: string;
	className?: string;
};

export function SkuList({ skus, label, className }: SkuListProps): JSX.Element {
	return (
		<ul
			aria-label={label}
			className={cn('flex flex-wrap gap-x-3 gap-y-1', className)}
		>
			{skus.map((sku, index) => (
				// A batch may name a sku twice, so the sku alone isn't a unique key.
				<li key={`${index}:${sku}`} className="min-w-0">
					<Text as="span" className="font-mono break-all">
						{sku}
					</Text>
				</li>
			))}
		</ul>
	);
}
