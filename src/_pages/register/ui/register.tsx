import type { JSX } from 'react';

import { AuthShell } from '@/widgets/auth-shell';

import { PAGE_TITLES } from '@/shared/config';

import { RegisterContent } from './register-content';

export function RegisterPage(): JSX.Element {
	return (
		<AuthShell title={PAGE_TITLES.REGISTER}>
			<RegisterContent />
		</AuthShell>
	);
}
