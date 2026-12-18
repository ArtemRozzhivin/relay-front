import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

export type Crumb = {
	label: string;
	href?: string;
};

export const PIPELINE_PARENT: Crumb = {
	label: PAGE_TITLES.PIPELINES,
	href: ROUTING_PATH.PIPELINES,
};

export const JOB_PARENT: Crumb = {
	label: PAGE_TITLES.JOBS,
	href: ROUTING_PATH.JOBS,
};
