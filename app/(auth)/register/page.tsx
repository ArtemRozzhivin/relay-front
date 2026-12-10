import type { JSX } from 'react';
import type { Metadata } from 'next';

import { RegisterPage } from '@/_pages/register';

export const metadata: Metadata = { title: 'Create an account' };

export default function Page(): JSX.Element {
	return <RegisterPage />;
}
