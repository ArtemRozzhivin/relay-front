import type { JSX } from 'react';

import { formatDateTime } from '@/shared/lib';

interface DateTimeProps {
	iso: string;
}

export function DateTime({ iso }: DateTimeProps): JSX.Element {
	return <time dateTime={iso}>{formatDateTime(iso)}</time>;
}
