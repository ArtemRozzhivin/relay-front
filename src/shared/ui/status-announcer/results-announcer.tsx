'use client';

import { type JSX, useState } from 'react';

type ResultsAnnouncerProps = {
	// What the list was asked for: only results that follow a change of it are read out.
	query: string;
	// Null while the results for query are loading.
	message: string | null;
};

export function ResultsAnnouncer({
	query,
	message,
}: ResultsAnnouncerProps): JSX.Element {
	const [announcedQuery, setAnnouncedQuery] = useState(query);
	const [text, setText] = useState('');

	if (query !== announcedQuery) {
		if (message !== null) {
			setAnnouncedQuery(query);
			setText(message);
		} else if (text !== '') {
			// Emptied while the new results load, so the same message twice is still read out.
			setText('');
		}
	}

	return (
		<span role="status" className="sr-only">
			{text}
		</span>
	);
}
