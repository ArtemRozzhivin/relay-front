import { type JSX, useId } from 'react';

import { SectionCard } from '@/shared/ui';

import { NEW_IMPORT_COPY as COPY } from '../config';
import { RuleList } from './rule-list';

export function ReimportNotes({
	className,
}: {
	className?: string;
}): JSX.Element {
	const headingId = useId();

	return (
		<SectionCard
			headingId={headingId}
			title={COPY.reimportTitle}
			className={className}
		>
			<RuleList rules={COPY.reimport} />
		</SectionCard>
	);
}
