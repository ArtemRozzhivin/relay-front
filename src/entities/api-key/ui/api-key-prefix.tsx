import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import { formatKeyPrefix } from '../lib/format-key-prefix';

interface ApiKeyPrefixProps {
	prefix: string;
	className?: string;
}

export function ApiKeyPrefix({
	prefix,
	className,
}: ApiKeyPrefixProps): JSX.Element {
	return (
		<Text as="span" className={cn('font-mono', className)}>
			{formatKeyPrefix(prefix)}
		</Text>
	);
}
