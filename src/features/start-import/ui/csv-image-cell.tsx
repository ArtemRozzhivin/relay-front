'use client';

import { type JSX, useState } from 'react';
import { ImageOff } from 'lucide-react';

import { cn } from '@/shared/lib';
import { ImagePlaceholder, Text } from '@/shared/ui';

import { START_IMPORT_COPY } from '../config';

type CsvImageCellProps = {
	url: string;
	text: string;
	clampClassName?: string;
};

export function CsvImageCell({
	url,
	text,
	clampClassName,
}: CsvImageCellProps): JSX.Element {
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const failed = failedUrl === url;

	return (
		<a
			href={url}
			target="_blank"
			rel="noreferrer"
			className="flex w-fit items-center gap-2 rounded-md"
		>
			<div className="flex size-9 shrink-0 overflow-hidden rounded-md border bg-muted">
				{failed ? (
					<ImagePlaceholder icon={ImageOff} iconClassName="size-4" />
				) : (
					// eslint-disable-next-line @next/next/no-img-element -- images are unoptimised, and this one's size is unknown
					<img
						src={url}
						alt=""
						loading="lazy"
						decoding="async"
						referrerPolicy="no-referrer"
						onError={() => setFailedUrl(url)}
						className="size-full object-contain"
					/>
				)}
			</div>
			{failed ? (
				// Wide enough to read which link is broken: the image column has no width of its own.
				<Text
					as="span"
					size="xs"
					variant="secondary"
					data-clamped
					className={cn('max-w-60 min-w-40 wrap-anywhere', clampClassName)}
				>
					{text}
					<span className="sr-only">{START_IMPORT_COPY.opensInNewTab}</span>
				</Text>
			) : (
				<span className="sr-only">
					{text}
					<span>{START_IMPORT_COPY.opensInNewTab}</span>
				</span>
			)}
		</a>
	);
}
