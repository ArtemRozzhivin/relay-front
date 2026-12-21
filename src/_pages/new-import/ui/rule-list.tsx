import type { JSX } from 'react';

import { Text } from '@/shared/ui';

export function RuleList({ rules }: { rules: readonly string[] }): JSX.Element {
	return (
		<ul className="flex list-disc flex-col gap-1.5 pl-4 marker:text-muted-foreground">
			{rules.map((rule) => (
				<li key={rule}>
					<Text size="xs">{rule}</Text>
				</li>
			))}
		</ul>
	);
}
