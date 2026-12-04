// What the `pipeline` entity may use from `job`: the keys of `pipeline.jobs`,
// and the event a pipeline refreshes on. Types from leaf files only, so
// `pipeline` never loads `job`'s model barrel (which imports `pipeline` back
// through `pipeline/@x/job`).
export type { JobStatus } from '../model/job-status';
export type { JobType } from '../model/job-type';
export type { JobUpdatedEvent } from '../model/job-updated-event';
