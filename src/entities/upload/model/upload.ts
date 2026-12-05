/**
 * A one-minute permission to put one CSV straight into S3 (`docs/relay/api.md`
 * §5; `relay-api/src/uploads/uploads.responses.ts:4-14`, made at
 * `relay-api/src/uploads/uploads.service.ts:41-71`). Relay never carries the
 * file: the browser POSTs it to `url`. How: `docs/relay/integration.md` §3.
 */
export type UploadSlip = {
	/**
	 * `uploads/<userId>/<uuid>.csv`, minted by the API: name it in
	 * `POST /pipelines` or an `import.csv` job once the file is in S3.
	 */
	key: string;
	/** S3's address (`https://<bucket>.s3.<region>.amazonaws.com/`): POST the file here, as multipart form data. */
	url: string;
	/**
	 * Send every one, as they are and first, then the file last. Opaque (`key`,
	 * `Policy`, `X-Amz-Signature`, …): never read, add or rename one.
	 */
	fields: Record<string, string>;
	/** 60 seconds after it was made: start the upload before then. */
	expiresAt: string;
	/** 52 428 800 (50 MB). S3 refuses a file of 0 bytes or over this. */
	maxBytes: number;
};
