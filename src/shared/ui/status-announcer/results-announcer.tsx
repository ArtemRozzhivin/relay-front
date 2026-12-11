'use client';

import { Fragment, type JSX, useState } from 'react';

type ResultsAnnouncerProps = {
	// What the list was asked for: only results that follow a change of it are read out.
	query: string;
	// Null while the results for query are loading.
	message: string | null;
};

type Announcement = {
	query: string;
	isWaiting: boolean;
	text: string;
	count: number;
};

export function ResultsAnnouncer({
	query,
	message,
}: ResultsAnnouncerProps): JSX.Element {
	const [announcement, setAnnouncement] = useState<Announcement>({
		query,
		isWaiting: false,
		text: '',
		count: 0,
	});

	let next = announcement;
	if (query !== next.query) next = { ...next, query, isWaiting: true };
	if (next.isWaiting && message !== null) {
		next = { ...next, isWaiting: false, text: message, count: next.count + 1 };
	} else if (next.isWaiting && next.text !== '') {
		next = { ...next, text: '' };
	}
	if (next !== announcement) setAnnouncement(next);

	return (
		<span role="status" className="sr-only">
			{/* A new text node each time, so the same message after a new query is read out again. */}
			<Fragment key={next.count}>{next.text}</Fragment>
		</span>
	);
}
