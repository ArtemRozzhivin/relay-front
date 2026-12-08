import type { JSX } from 'react';
import Link from 'next/link';

import { ROUTING_PATH } from '@/shared/config';
import { Button, Card, CardContent, H2, Text } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';

export function PipelineFailedNotice(): JSX.Element {
	return (
		<Card size="sm">
			<CardContent className="flex flex-col items-start gap-3">
				<H2 className="text-lg">{COPY.failedTitle}</H2>
				<Text>{COPY.failedBody}</Text>
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>{COPY.startNewImport}</Link>
				</Button>
			</CardContent>
		</Card>
	);
}
