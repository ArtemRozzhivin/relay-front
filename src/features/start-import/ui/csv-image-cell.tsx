'use client';

import { type JSX, useState } from 'react';
import { ImageOff } from 'lucide-react';

import { cn } from '@/shared/lib';
import { ImagePlaceholder } from '@/shared/ui';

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
			<span
				className={
					failed
						? cn(
								'min-w-0 text-body-xs break-all text-muted-foreground',
								clampClassName,
							)
						: 'sr-only'
				}
			>
				{text}
				<span className="sr-only">{START_IMPORT_COPY.opensInNewTab}</span>
			</span>
		</a>
	);
}
