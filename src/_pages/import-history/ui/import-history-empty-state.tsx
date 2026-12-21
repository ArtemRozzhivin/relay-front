import type { JSX } from 'react';
import Link from 'next/link';
import { FileUp } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, EmptyState } from '@/shared/ui';

import { IMPORT_HISTORY_COPY } from '../config';

export function NoImportsYet(): JSX.Element {
	return (
		<EmptyState
			icon={FileUp}
			title={IMPORT_HISTORY_COPY.noImports}
			description={IMPORT_HISTORY_COPY.noImportsDescription}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						{IMPORT_HISTORY_COPY.startImport}
					</Link>
				</Button>
			}
		/>
	);
}
