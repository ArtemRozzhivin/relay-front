import type { JSX } from 'react';

import { CreateApiKey } from '@/features/create-api-key';

import { getPublicApiBaseUrl } from '@/shared/config';
import { PageShell, Panel, PanelHeader } from '@/shared/ui';

import { ApiKeyUsage } from './api-key-usage';
import { ApiKeysList } from './api-keys-list';
import { RotationTip } from './rotation-tip';

const KEYS_HEADING_ID = 'api-keys-heading';

export function ApiKeysPage(): JSX.Element {
	return (
		<PageShell
			title="API keys"
			description="Keys let your own scripts call Relay without your password."
			action={<CreateApiKey />}
		>
			<Panel as="section" aria-labelledby={KEYS_HEADING_ID}>
				<PanelHeader
					headingId={KEYS_HEADING_ID}
					title="Your keys"
					description={<RotationTip />}
				/>
				<ApiKeysList />
			</Panel>
			<ApiKeyUsage baseUrl={getPublicApiBaseUrl()} />
		</PageShell>
	);
}
