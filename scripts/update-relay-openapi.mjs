import { writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

const target = fileURLToPath(
	new URL('../src/shared/api/msw/relay-openapi.json', import.meta.url),
);
const apiUrl = (process.env.RELAY_API_URL || 'http://localhost:3000').replace(
	/\/+$/,
	'',
);
const source = `${apiUrl}/docs/openapi.json`;

const response = await fetch(source).catch((error) => {
	throw new Error(`Can't reach ${source}: is the Relay API running?`, {
		cause: error,
	});
});
if (!response.ok) {
	throw new Error(`GET ${source} answered ${response.status}`);
}

const document = await response.json();
if (
	typeof document.openapi !== 'string' ||
	typeof document.paths !== 'object'
) {
	throw new Error(`${source} is not an OpenAPI document`);
}

// Through Prettier, so `npm run format:check` accepts the file as written.
const options = await resolveConfig(target);
await writeFile(
	target,
	await format(JSON.stringify(document), { ...options, filepath: target }),
);

console.log(
	`Wrote OpenAPI ${document.openapi} from ${source} to ${relative(process.cwd(), target)}`,
);
