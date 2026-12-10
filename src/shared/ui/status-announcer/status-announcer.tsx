'use client';

import { type JSX, useState } from 'react';

interface StatusAnnouncerProps {
	message: string;
}

export function StatusAnnouncer({
	message,
}: StatusAnnouncerProps): JSX.Element {
	const [initialMessage] = useState(message);
	const [hasChanged, setHasChanged] = useState(false);

	if (!hasChanged && message !== initialMessage) setHasChanged(true);

	// Mounted empty, so only a change is read out, never the status the page opened with.
	return (
		<span role="status" className="sr-only">
			{hasChanged ? message : null}
		</span>
	);
}
