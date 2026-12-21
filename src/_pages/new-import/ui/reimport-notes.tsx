import { type JSX, useId } from 'react';

import { Panel, PanelBody, PanelHeader } from '@/shared/ui';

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
			<PanelBody>
				<RuleList rules={COPY.reimport} />
			</PanelBody>
		</Panel>
	);
}
