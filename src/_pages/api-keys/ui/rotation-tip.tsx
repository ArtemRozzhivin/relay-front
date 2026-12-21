'use client';

import type { JSX } from 'react';

import { useKeyAllowance } from '@/features/create-api-key';

const ROTATE_WITH_ROOM =
	'To rotate a key, create the new one, move your scripts to it, then revoke the old one.';
const ROTATE_AT_LIMIT =
	'Your plan has no room for another key, so to rotate one, revoke the old key first, then create the new one. Scripts using the old key stop working until they get the new one.';

export function RotationTip(): JSX.Element {
	const allowance = useKeyAllowance(null);

	return <>{allowance.kind === 'full' ? ROTATE_AT_LIMIT : ROTATE_WITH_ROOM}</>;
}
