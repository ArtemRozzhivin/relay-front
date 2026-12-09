import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export const THEMES = ['light', 'dark'] as const;

export type Theme = (typeof THEMES)[number];

export async function expectNoAxeViolations(
	page: Page,
	testInfo: TestInfo,
	name: string,
	theme: Theme,
): Promise<void> {
	await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));

	const { violations } = await new AxeBuilder({ page })
		.withTags(WCAG_TAGS)
		.analyze();
	await testInfo.attach('axe-violations', {
		body: JSON.stringify(
			violations.map(({ id, impact, help, nodes }) => ({
				page: name,
				theme,
				id,
				impact,
				help,
				targets: nodes.map(({ target }) => target.join(' ')),
			})),
			null,
			2,
		),
		contentType: 'application/json',
	});

	expect(
		violations.map(
			({ id, impact, nodes }) =>
				`${id} (${impact}): ${nodes.map(({ target }) => target.join(' ')).join(', ')}`,
		),
	).toEqual([]);
}
