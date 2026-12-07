// Relay stamps finishedAt up to ~7 s before the write commits (Prisma's 2 s wait + 5 s timeout).
export const COMMIT_LAG_MARGIN_MS = 10_000;
