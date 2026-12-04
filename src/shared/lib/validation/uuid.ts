import { z } from 'zod';

// The API checks every path id with Zod's `z.uuid()` (e.g.
// `relay-api/src/api-keys/api-keys.schema.ts:19`); the same check here means
// an id it would refuse is never sent.
const uuidSchema = z.uuid();

/**
 * True when `value` is an id the API accepts in a path (X-VAL-03). A page
 * whose URL id fails this shows its not-found state and sends no request: the
 * API would answer `400 VALIDATION_FAILED "Invalid UUID"`.
 *
 * @param value - Anything, typically a route param.
 * @returns Whether it is an RFC 9562 UUID string (any case), as `z.uuid()`
 *   defines it.
 */
export function isUuid(value: unknown): value is string {
	return uuidSchema.safeParse(value).success;
}
