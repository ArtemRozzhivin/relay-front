// Runs inside relay-api's image (compose.yml → bucket), whose node_modules hold the S3 client.
import {
	BucketAlreadyOwnedByYou,
	CreateBucketCommand,
	PutBucketCorsCommand,
	S3Client,
} from '@aws-sdk/client-s3';

const {
	S3_BUCKET: bucket,
	S3_ENDPOINT: endpoint,
	AWS_REGION: region,
} = process.env;
const origins = (process.env.BUCKET_CORS_ORIGINS ?? '')
	.split(',')
	.map((origin) => origin.trim())
	.filter(Boolean);

const client = new S3Client({ region, endpoint, forcePathStyle: true });

try {
	await client.send(new CreateBucketCommand({ Bucket: bucket }));
} catch (error) {
	if (!(error instanceof BucketAlreadyOwnedByYou)) throw error;
}

// The upload page posts the file straight to the bucket, from the dashboard's origin.
await client.send(
	new PutBucketCorsCommand({
		Bucket: bucket,
		CORSConfiguration: {
			CORSRules: [
				{
					AllowedOrigins: origins,
					AllowedMethods: ['GET', 'HEAD', 'POST', 'PUT'],
					AllowedHeaders: ['*'],
					ExposeHeaders: ['ETag'],
					MaxAgeSeconds: 600,
				},
			],
		},
	}),
);

console.log(`Bucket ${bucket} ready for ${origins.join(', ')}`);
