// What the `job` entity may use from `pipeline`: the types a `pipeline.finalize`
// job's result holds. Leaf files only, so `job` never loads `pipeline`'s model
// barrel (which imports `job` back through `job/@x/pipeline`).
export type { PipelineStatus } from '../model/pipeline-status';
export type { PipelineSummary } from '../model/pipeline-summary';
