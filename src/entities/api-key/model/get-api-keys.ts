import type { ApiSuccessResponse } from '@/shared/types';

import type { ApiKey } from './api-key';

export type GetApiKeysResponse = ApiSuccessResponse<ApiKey[]>;
