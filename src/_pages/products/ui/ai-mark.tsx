import type { JSX, ReactNode } from 'react';
import { Sparkles } from 'lucide-react';

import { Text } from '@/shared/ui';

type AiMarkProps = {
	children: ReactNode;
};

export function AiMark({ children }: AiMarkProps): JSX.Element {
	return (
		<Text
			as="span"
			size="xs"
			variant="secondary"
			className="inline-flex items-center gap-1"
		>
			<Sparkles aria-hidden="true" className="size-3" />
			{children}
		</Text>
	);
}
