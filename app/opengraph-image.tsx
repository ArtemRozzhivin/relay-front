import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { SITE_NAME, SITE_STATEMENT } from '@/shared/config';

export const alt = `${SITE_NAME}: ${SITE_STATEMENT}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// The image is drawn by Satori, which reads neither classes nor CSS variables: the light theme's tokens in sRGB.
const COLOR = { background: '#F4F6FA', foreground: '#141A33' } as const;

export default async function Image(): Promise<ImageResponse> {
	const mark = await readFile(path.join(process.cwd(), 'app/icon.svg'));
	const markSrc = `data:image/svg+xml;base64,${mark.toString('base64')}`;

	return new ImageResponse(
		<div
			style={{
				display: 'flex',
				flexDirection: 'column',
				justifyContent: 'space-between',
				width: '100%',
				height: '100%',
				padding: 80,
				background: COLOR.background,
				color: COLOR.foreground,
			}}
		>
			<div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
				<img src={markSrc} width={88} height={88} alt="" />
				<div style={{ fontSize: 60, letterSpacing: -1 }}>{SITE_NAME}</div>
			</div>
			<div
				style={{
					display: 'flex',
					maxWidth: 980,
					fontSize: 68,
					lineHeight: 1.15,
					letterSpacing: -1.5,
					textWrap: 'balance',
				}}
			>
				{SITE_STATEMENT}
			</div>
		</div>,
		size,
	);
}
