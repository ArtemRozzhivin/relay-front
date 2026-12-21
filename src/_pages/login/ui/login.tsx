import type { JSX } from 'react';

import { AuthShell } from '@/widgets/auth-shell';

import { PAGE_TITLES } from '@/shared/config';

import { LoginContent } from './login-content';

export function LoginPage(): JSX.Element {
	return (
		<AuthShell title={PAGE_TITLES.LOGIN}>
			<LoginContent />
		</AuthShell>
	);
}
