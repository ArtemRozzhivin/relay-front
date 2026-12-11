'use client';

import type { JSX } from 'react';

import {
	formatDateTime,
	formatRelativeTime,
	RELATIVE_TIME_REFRESH_MS,
} from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';

import { Text } from '../text';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';

interface RelativeTimeProps {
	iso: string;
	className?: string;
}

export function RelativeTime({
	iso,
	className,
}: RelativeTimeProps): JSX.Element {
	// Read for the re-render alone: formatRelativeTime reads the clock itself.
	useNow(RELATIVE_TIME_REFRESH_MS);

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Text as="span" tabIndex={0} className={className}>
					<time dateTime={iso}>{formatRelativeTime(iso)}</time>
				</Text>
			</TooltipTrigger>
			<TooltipContent>{formatDateTime(iso)}</TooltipContent>
		</Tooltip>
	);
}
