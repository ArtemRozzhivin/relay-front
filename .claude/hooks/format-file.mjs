import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';

const FORMATTED_EXTENSIONS = new Set([
	'.ts',
	'.tsx',
	'.mts',
	'.js',
	'.jsx',
	'.mjs',
	'.json',
	'.css',
	'.scss',
	'.md',
	'.yml',
	'.yaml',
]);

function isInside(root, file) {
	const relative = path.relative(root, file);
	return (
		relative !== '' &&
		relative !== '..' &&
		!relative.startsWith(`..${path.sep}`) &&
		!path.isAbsolute(relative)
	);
}

let input = '';
for await (const chunk of process.stdin) input += chunk;

try {
	const root = realpathSync(process.env.CLAUDE_PROJECT_DIR || process.cwd());
	const filePath = JSON.parse(input).tool_input?.file_path;
	const file = realpathSync(path.resolve(root, filePath));

	if (
		isInside(root, file) &&
		FORMATTED_EXTENSIONS.has(path.extname(file).toLowerCase())
	) {
		// No shell, and the root config only: a nested prettier.config.* is code Prettier would run.
		execFileSync(
			process.execPath,
			[
				path.join(root, 'node_modules/prettier/bin/prettier.cjs'),
				'--config',
				path.join(root, '.prettierrc'),
				'--write',
				'--',
				file,
			],
			{ cwd: root, stdio: 'ignore' },
		);
	}
} catch {
	// Formatting is best effort: a failed run must never fail the edit.
}
