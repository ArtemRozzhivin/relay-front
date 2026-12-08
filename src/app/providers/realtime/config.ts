import { SOCKET_UNAVAILABLE_RETRY_MS } from '@/shared/config';

export const SOCKET_RETRY_FIRST_MS = SOCKET_UNAVAILABLE_RETRY_MS;

export const SOCKET_RETRY_FACTOR = 2;

// Each retry may spend a refresh, and every user shares the Next server's 60 refreshes a minute.
export const SOCKET_RETRY_MAX_MS = 60_000;
