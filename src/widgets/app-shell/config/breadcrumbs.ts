import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

export type Crumb = {
	label: string;
	href?: string;
};

// Until a list of pipelines exists, a pipeline is reached from the imports that started it.
export const PIPELINE_PARENT: Crumb = {
	label: PAGE_TITLES.IMPORTS.ROOT,
	href: ROUTING_PATH.IMPORTS.ROOT,
};

export const JOB_PARENT: Crumb = {
	label: PAGE_TITLES.JOBS,
	href: ROUTING_PATH.JOBS,
};
