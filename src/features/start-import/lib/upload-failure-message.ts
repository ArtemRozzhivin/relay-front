import type { UploadFailure } from '../api/upload-to-presigned-post';
import { UPLOAD_COPY, uploadRefusedMessage } from '../config';

export function uploadFailureMessage(failure: UploadFailure): string {
	switch (failure.kind) {
		case 'expired':
			return UPLOAD_COPY.expired;
		case 'too-large':
			return UPLOAD_COPY.tooLarge;
		case 'refused':
			return uploadRefusedMessage(failure.code, failure.status);
		case 'network':
			return UPLOAD_COPY.network;
		case 'aborted':
			return UPLOAD_COPY.cancelled;
	}
}
