export const UPGRADE_POLL_MS = 2_000;

// Stripe's webhook usually lands within seconds; past this, a reload later is the better advice.
export const UPGRADE_TIMEOUT_MS = 30_000;

export const UPGRADE_HINT_FROM = 0.8;
