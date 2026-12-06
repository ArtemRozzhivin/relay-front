// Fixture factories for Relay's entities (C10). Each returns a fresh object
// typed with its entity's type and shaped like the API's real answers; pass
// fields to override. Wrap them for MSW with `ok(...)` and `page(...)` from
// `@/shared/api/msw`.
export * from './api-key';
export * from './ids';
export * from './job';
export * from './pipeline';
export * from './product';
export * from './session';
export * from './upload';
