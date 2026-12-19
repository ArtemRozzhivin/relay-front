import { type JSX, useId } from 'react';

import { Panel, PanelHeader } from '@/shared/ui';

import { NEW_IMPORT_COPY as COPY } from '../config';
import { RuleList } from './rule-list';

export function ReimportNotes({
	className,
}: {
	className?: string;
}): JSX.Element {
	const headingId = useId();

	return (
		<Panel as="section" aria-labelledby={headingId} className={className}>
			<PanelHeader headingId={headingId} title={COPY.reimportTitle} />
			<div className="p-4">
				<RuleList rules={COPY.reimport} />
			</div>
		</Panel>
	);
}
