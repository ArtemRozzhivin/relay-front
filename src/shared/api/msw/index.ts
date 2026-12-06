// The test-only MSW kit: never import it from app code (`@/shared/api` doesn't
// re-export it, so it stays out of the bundle).
export * from './handlers';
export * from './relay-envelope';
export * from './server';
