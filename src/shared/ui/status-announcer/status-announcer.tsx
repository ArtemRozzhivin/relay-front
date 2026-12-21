'use client';

import { Fragment, type JSX, useState } from 'react';

interface StatusAnnouncerProps {
	message: string;
	// A new key reads the same message out again, as a new answer that repeats the last one's text.
	messageKey?: string | number;
}

export function StatusAnnouncer({
	message,
	messageKey,
}: StatusAnnouncerProps): JSX.Element {
	const [initialMessage] = useState(message);
	const [hasChanged, setHasChanged] = useState(false);

	if (!hasChanged && message !== initialMessage) setHasChanged(true);

	// Mounted empty, so only a change is read out, never the status the page opened with.
	// aria-live spelled out: Radix's modal menus and dialogs aria-hide everything else but [aria-live].
	return (
		<span role="status" aria-live="polite" className="sr-only">
			{hasChanged ? <Fragment key={messageKey}>{message}</Fragment> : null}
		</span>
	);
}
