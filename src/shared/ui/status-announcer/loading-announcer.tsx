'use client';

import { type JSX, useEffect, useRef } from 'react';

interface LoadingAnnouncerProps {
	label: string;
}

export function LoadingAnnouncer({
	label,
}: LoadingAnnouncerProps): JSX.Element {
	const statusRef = useRef<HTMLSpanElement>(null);

	useEffect(() => {
		// Written after mount: a live region that appears with its text already inside isn't read out.
		if (statusRef.current) statusRef.current.textContent = label;
	}, [label]);

	return <span ref={statusRef} role="status" className="sr-only" />;
}
