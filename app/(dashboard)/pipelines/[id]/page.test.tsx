import { describe, expect, it } from 'vitest';

import { PipelinePage } from '@/_pages/pipeline';

import Page from './page';

const ID = '3f1e2d4c-5b6a-4798-8a9b-0c1d2e3f4a5b';

const render = (id: string) => Page({ params: Promise.resolve({ id }) });

describe('/pipelines/[id] route', () => {
	it('WHEN the id is in lower case THEN the pipeline page renders for it', async () => {
		const element = await render(ID);

		expect(element.type).toBe(PipelinePage);
		expect(element.props).toStrictEqual({ id: ID });
	});

	it('WHEN the id has upper-case letters THEN the route redirects to its lower-case address', async () => {
		await expect(render(ID.toUpperCase())).rejects.toMatchObject({
			digest: expect.stringContaining(`;/pipelines/${ID};`),
		});
	});
});
