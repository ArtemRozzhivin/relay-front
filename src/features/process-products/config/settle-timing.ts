// A worker takes the allowance moments after it starts a job; a billing read this long after includes it.
export const ALLOWANCE_TAKEN_WITHIN_MS = 10_000;

// An answer lands within seconds of its job's first events; a minute leaves room for a slow network.
export const EARLY_STATUS_KEPT_MS = 60_000;
// Above the largest burst the API sends at once: a bulk retry publishes up to 1000 events.
export const MAX_EARLY_STATUSES = 2000;

// Each connect, each dialog and each press can ask: one reading of a type at a time, and none within this.
export const SETTLE_GAP_MS = 30_000;
export const READS_AT_ONCE = 5;
export const MAX_JOB_PAGES = 3;
// Relay's clock and this one disagree a little: read back this far before the oldest kept batch.
export const CLOCK_SKEW_MS = 5 * 60_000;
// A request given up on may still be committing: "not found" means never only this long after the last send.
export const UNCOMMITTED_AFTER_MS = 2 * 60_000;
