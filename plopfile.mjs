import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

/* ── helpers ─────────────────────────────────────────────────────────────── */

const isKebab = (s) => /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(String(s));
const kebabValidate = (v) => isKebab(v) || 'Use kebab-case, e.g. my-slice';
const entityExists = (v) => {
	if (!isKebab(v)) return 'Use kebab-case';
	if (!existsSync(`src/entities/${v}`)) {
		return `No entity "${v}" in src/entities — create it first (npx plop entity ${v})`;
	}
	return true;
};
const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ENDPOINT_KINDS = ['query', 'mutation', 'infinite'];

// The suffix of the hook RTK Query generates for each endpoint kind.
const RTK_HOOK_SUFFIX = {
	query: 'Query',
	mutation: 'Mutation',
	infinite: 'InfiniteQuery',
};

/* ── marker edits ────────────────────────────────────────────────────────── */

// The anchors `injectEndpoint` edits in `api/<entity>.ts`, as the entity
// template writes them; `build` may already be named by an earlier endpoint.
const SHARED_API_IMPORT =
	/import\s+\{[^}]*\bapi\b[^}]*\}\s*from\s*'@\/shared\/api';/;
const ENDPOINTS_OPENER = /endpoints:\s*\(\s*(?:build)?\s*\)\s*=>\s*\(\{/;

const markerMissing = (file, marker) =>
	new Error(
		`${file}: "${marker}" is missing. Restore it (docs/PATTERNS.md → Keep the generator markers), then run the generator again.`,
	);

/**
 * Inserts `line` just above `marker`, at the marker's indentation, so the
 * marker stays last. A line already present is not added twice.
 *
 * @throws {Error} When `content` doesn't hold `marker`: a silent no-op would
 *   leave generated code that nothing exports.
 */
function insertBeforeMarker(content, marker, line, file) {
	const at = new RegExp(`^([ \\t]*)${escapeRegExp(marker)}`, 'm');
	if (!at.test(content)) throw markerMissing(file, marker);
	if (content.split('\n').some((l) => l.trim() === line.trim())) {
		return content;
	}
	return content.replace(
		at,
		(_, indent) => `${indent}${line}\n${indent}${marker}`,
	);
}

const specifiersOf = (list) =>
	list
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
const localNameOf = (specifier) =>
	specifier
		.replace(/^type\s+/, '')
		.split(/\s+as\s+/)
		.pop()
		.trim();

/**
 * Makes `names` importable from `source`, once. A name an import of `source`
 * already brings in is skipped; the others join an existing named import of
 * the same kind (a type joins a value import as `type X`), else a new import
 * goes below `import { api } …`. The `fix` action sorts them afterwards.
 */
function ensureImport(content, { source, names, typeOnly = false }) {
	const pattern = new RegExp(
		`import\\s+(type\\s+)?\\{([^}]*)\\}\\s*from\\s*'${escapeRegExp(source)}';`,
		'g',
	);
	const imports = [...content.matchAll(pattern)];
	const imported = new Set(
		imports.flatMap((m) => specifiersOf(m[2]).map(localNameOf)),
	);
	const missing = names.filter((n) => !imported.has(n));
	if (missing.length === 0) return content;

	const sameKind = imports.find((m) => Boolean(m[1]) === typeOnly);
	const target = sameKind ?? (typeOnly ? imports[0] : undefined);
	if (target) {
		const prefix = typeOnly && !target[1] ? 'type ' : '';
		const merged = [
			...specifiersOf(target[2]),
			...missing.map((n) => prefix + n),
		];
		const rebuilt = `import ${target[1] ?? ''}{ ${merged.join(', ')} } from '${source}';`;
		return content.replace(target[0], () => rebuilt);
	}

	const line = `import ${typeOnly ? 'type ' : ''}{ ${missing.join(', ')} } from '${source}';`;
	return content.replace(SHARED_API_IMPORT, (anchor) => `${anchor}\n${line}`);
}

/**
 * Checks that an entity's api file can take a new endpoint: every anchor
 * `injectEndpoint` edits is there, and neither the endpoint nor its hook
 * exists yet.
 *
 * @param names - `{ apiVar, endpoint, hook }`: `jobApi`, `getJobs`,
 *   `useGetJobsInfiniteQuery`.
 * @throws {Error} Naming the file and what is missing or already taken.
 */
function assertEndpointAnchors(content, { apiVar, endpoint, hook }, file) {
	if (!SHARED_API_IMPORT.test(content)) {
		throw markerMissing(file, "import { api } from '@/shared/api';");
	}
	if (!ENDPOINTS_OPENER.test(content)) {
		throw markerMissing(file, 'endpoints: () => ({');
	}
	const declaration = new RegExp(
		`\\b${apiVar}\\s*=\\s*api\\.injectEndpoints\\(`,
	);
	if (!declaration.test(content)) {
		throw markerMissing(file, `export const ${apiVar} = api.injectEndpoints(`);
	}
	for (const marker of ['// plop:endpoint', '// plop:hook']) {
		if (!content.includes(marker)) throw markerMissing(file, marker);
	}
	if (new RegExp(`^\\s*${endpoint}\\s*:\\s*build\\.`, 'm').test(content)) {
		throw new Error(`${file}: the endpoint "${endpoint}" already exists.`);
	}
	if (new RegExp(`\\b${hook}\\b`).test(content)) {
		throw new Error(`${file}: "${hook}" is already exported.`);
	}
}

/**
 * Injects an RTK Query endpoint and its hook export into an entity's api file.
 *
 * Edits only the anchors: `endpoints: () => ({` gains its `build` parameter,
 * the endpoint goes above `// plop:endpoint`, its hook export above
 * `// plop:hook`. `API_ROUTES` and `HTTP_METHODS`, plus what the kind needs
 * (`ApiSuccessResponse`; `Page` and `compactParams` for `infinite`), are
 * imported once, merged into any import of the same module.
 *
 * @param content - The api file.
 * @param kind - `query`, `mutation` or `infinite`.
 * @param names - `{ apiVar, endpoint, hook }`, as for `assertEndpointAnchors`.
 * @param snippet - The rendered `endpoint-<kind>.ts.hbs`.
 * @param file - The file's path, for error messages.
 * @returns The edited file.
 * @throws {Error} When an anchor or marker is missing, or the endpoint exists.
 */
function injectEndpoint(content, kind, names, snippet, file) {
	assertEndpointAnchors(content, names, file);

	let next = content.replace(ENDPOINTS_OPENER, 'endpoints: (build) => ({');
	next = ensureImport(next, {
		source: '@/shared/config',
		names: ['API_ROUTES', 'HTTP_METHODS'],
	});
	next = ensureImport(next, {
		source: '@/shared/types',
		names:
			kind === 'infinite'
				? ['ApiSuccessResponse', 'Page']
				: ['ApiSuccessResponse'],
		typeOnly: true,
	});
	if (kind === 'infinite') {
		next = ensureImport(next, {
			source: '@/shared/lib',
			names: ['compactParams'],
		});
	}
	next = insertBeforeMarker(next, '// plop:endpoint', snippet.trim(), file);
	return insertBeforeMarker(
		next,
		'// plop:hook',
		`export const { ${names.hook} } = ${names.apiVar};`,
		file,
	);
}

/**
 * The client's tag types (`API_TAG_TYPES` in `src/shared/api/api.ts`), read
 * from the source so a generated `providesTags` always type-checks.
 */
function readTagTypes() {
	const file = 'src/shared/api/api.ts';
	if (!existsSync(file)) return [];
	const list = readFileSync(file, 'utf8').match(
		/API_TAG_TYPES\s*=\s*\[([^\]]*)\]/,
	);
	return list ? [...list[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
}

/** Adds `line` after the file's last import statement, once. */
function addImportLine(content, line, file) {
	if (content.includes(line)) return content;
	const last = [...content.matchAll(/^import\s[^;]*;$/gm)].at(-1);
	if (!last) throw new Error(`${file}: no import to place "${line}" after.`);
	const end = last.index + last[0].length;
	return `${content.slice(0, end)}\n${line}${content.slice(end)}`;
}

/* ── headless prompts ────────────────────────────────────────────────────── */

/**
 * Agents and CI run plop without a terminal, where inquirer waits for ever on
 * a piped stdin (and crashes on `/dev/null`). Without a TTY a required
 * argument left out fails at once, and an `optional` prompt takes its default,
 * so `npx plop page jobs` never waits for the optional route segment.
 */
function registerHeadlessPrompts(plop) {
	const prompts = plop.inquirer.prompt.prompts;
	const interactive = () => Boolean(process.stdin.isTTY);
	const Input = prompts.input;

	for (const type of ['input', 'list', 'confirm']) {
		const Prompt = prompts[type];
		plop.setPrompt(
			type,
			class extends Prompt {
				run() {
					if (interactive()) return super.run();
					return Promise.reject(
						new Error(
							`No "${this.opt.name}" argument and no terminal to ask for it: pass every argument (.claude/skills/fsd/SKILL.md → Running non-interactively).`,
						),
					);
				}
			},
		);
	}

	plop.setPrompt(
		'optional',
		class extends Input {
			run() {
				if (interactive()) return super.run();
				return Promise.resolve(this.opt.default ?? '');
			}
		},
	);
}

/* ── plopfile ────────────────────────────────────────────────────────────── */

export default function (plop) {
	plop.setHelper('basename', (p) => String(p).split('/').pop());
	registerHeadlessPrompts(plop);

	// The same case helpers the templates use, so a name built here (a hook
	// export, a path) always matches the one a template renders.
	const camel = plop.getHelper('camelCase');
	const pascal = plop.getHelper('pascalCase');
	const kebab = plop.getHelper('kebabCase');

	// eslint --fix (import order, unused imports) and Prettier on exactly the
	// given paths, so the output passes the linters and no other file moves.
	plop.setActionType('fix', (answers, config, plopApi) => {
		const targets = config.paths.map((p) => plopApi.renderString(p, answers));
		const leftOver = [];
		try {
			execFileSync('npx', ['eslint', '--fix', ...targets], {
				stdio: 'ignore',
			});
		} catch {
			// Non-fatal: the files are written; the result line says what to check.
			leftOver.push('eslint');
		}
		try {
			execFileSync('npx', ['prettier', '--write', ...targets], {
				stdio: 'ignore',
			});
		} catch {
			leftOver.push('prettier');
		}
		return leftOver.length === 0
			? targets.join(' ')
			: `${targets.join(' ')} — ${leftOver.join(' and ')} still report problems: run npx ${leftOver[0]} on these files`;
	});

	/** The actions, then one `fix` over exactly the files they write (DC16). */
	const withFix = (actions) => [
		...actions,
		{ type: 'fix', paths: actions.map((action) => action.path) },
	];

	/* entity ──────────────────────────────────────────────────────────────── */
	plop.setGenerator('entity', {
		description: 'entity slice (ui + api + model)',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Entity name (kebab-case):',
				validate: kebabValidate,
			},
		],
		actions: () => {
			const base = 'src/entities/{{kebabCase name}}';
			return withFix([
				{
					type: 'add',
					path: `${base}/index.ts`,
					templateFile: 'plop/templates/entity/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/api/index.ts`,
					templateFile: 'plop/templates/entity/api/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/api/{{kebabCase name}}.ts`,
					templateFile: 'plop/templates/entity/api/entity.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/model/index.ts`,
					templateFile: 'plop/templates/entity/model/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/model/{{kebabCase name}}.ts`,
					templateFile: 'plop/templates/entity/model/entity.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/ui/index.ts`,
					templateFile: 'plop/templates/entity/ui/index.ts.hbs',
				},
			]);
		},
	});

	/* feature ─────────────────────────────────────────────────────────────── */
	plop.setGenerator('feature', {
		description: 'feature slice (ui + model)',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Feature name (kebab-case):',
				validate: kebabValidate,
			},
			{
				type: 'confirm',
				name: 'isForm',
				message: 'Form feature (react-hook-form + zod)?',
				default: false,
			},
		],
		actions: (data) => {
			const base = 'src/features/{{kebabCase name}}';
			const index = {
				type: 'add',
				path: `${base}/index.ts`,
				templateFile: 'plop/templates/feature/index.ts.hbs',
			};
			if (data.isForm) {
				return withFix([
					index,
					{
						type: 'add',
						path: `${base}/ui/index.ts`,
						templateFile: 'plop/templates/feature/ui/form-index.ts.hbs',
					},
					{
						type: 'add',
						path: `${base}/ui/{{kebabCase name}}-form.tsx`,
						templateFile: 'plop/templates/feature/ui/form.tsx.hbs',
					},
					{
						type: 'add',
						path: `${base}/model/index.ts`,
						templateFile: 'plop/templates/feature/model/form-index.ts.hbs',
					},
					{
						type: 'add',
						path: `${base}/model/{{kebabCase name}}.schema.ts`,
						templateFile: 'plop/templates/feature/model/schema.ts.hbs',
					},
					{
						type: 'add',
						path: `${base}/model/use-{{kebabCase name}}-form.ts`,
						templateFile: 'plop/templates/feature/model/use-form.ts.hbs',
					},
				]);
			}
			return withFix([
				index,
				{
					type: 'add',
					path: `${base}/ui/index.ts`,
					templateFile: 'plop/templates/feature/ui/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/ui/{{kebabCase name}}.tsx`,
					templateFile: 'plop/templates/feature/ui/component.tsx.hbs',
				},
				{
					type: 'add',
					path: `${base}/model/index.ts`,
					templateFile: 'plop/templates/feature/model/index.ts.hbs',
				},
			]);
		},
	});

	/* widget ──────────────────────────────────────────────────────────────── */
	plop.setGenerator('widget', {
		description: 'widget slice (ui)',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Widget name (kebab-case):',
				validate: kebabValidate,
			},
		],
		actions: () => {
			const base = 'src/widgets/{{kebabCase name}}';
			return withFix([
				{
					type: 'add',
					path: `${base}/index.ts`,
					templateFile: 'plop/templates/widget/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/ui/index.ts`,
					templateFile: 'plop/templates/widget/ui/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/ui/{{kebabCase name}}.tsx`,
					templateFile: 'plop/templates/widget/ui/component.tsx.hbs',
				},
			]);
		},
	});

	/* page ────────────────────────────────────────────────────────────────── */
	plop.setGenerator('page', {
		description: 'page slice (ui) + its route file',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Page name (kebab-case):',
				validate: kebabValidate,
			},
			{
				type: 'optional',
				name: 'param',
				message: 'Dynamic segment, e.g. id for [id] (empty: a static page):',
				default: '',
				validate: (v) =>
					v === '' ||
					/^[a-z][a-zA-Z0-9]*$/.test(v) ||
					'A camelCase segment name, e.g. id',
			},
		],
		actions: (data) => {
			const base = 'src/_pages/{{kebabCase name}}';
			return withFix([
				{
					type: 'add',
					path: `${base}/index.ts`,
					templateFile: 'plop/templates/page/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/ui/{{kebabCase name}}.tsx`,
					templateFile: 'plop/templates/page/ui/page.tsx.hbs',
				},
				{
					type: 'add',
					path: data.param
						? 'app/{{kebabCase name}}/[{{param}}]/page.tsx'
						: 'app/{{kebabCase name}}/page.tsx',
					templateFile: 'plop/templates/page/app-route.tsx.hbs',
				},
			]);
		},
	});

	/* shared-ui ───────────────────────────────────────────────────────────── */
	plop.setGenerator('shared-ui', {
		description: 'shared UI-kit component',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Component name (kebab-case):',
				validate: kebabValidate,
			},
		],
		actions: () => {
			const barrel = 'src/shared/ui/index.ts';
			return withFix([
				{
					type: 'add',
					path: 'src/shared/ui/{{kebabCase name}}/index.ts',
					templateFile: 'plop/templates/shared-ui/index.ts.hbs',
				},
				{
					type: 'add',
					path: 'src/shared/ui/{{kebabCase name}}/{{kebabCase name}}.tsx',
					templateFile: 'plop/templates/shared-ui/component.tsx.hbs',
				},
				{
					type: 'modify',
					path: barrel,
					transform: (content, data) =>
						insertBeforeMarker(
							content,
							'// plop:component',
							`export * from './${kebab(data.name)}';`,
							barrel,
						),
				},
			]);
		},
	});

	/* hook ────────────────────────────────────────────────────────────────── */
	plop.setGenerator('hook', {
		description: 'shared client hook (shared/lib/hooks)',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Hook name without "use" (kebab-case, e.g. media-query):',
				validate: kebabValidate,
			},
		],
		actions: () => {
			const barrel = 'src/shared/lib/hooks/index.ts';
			return withFix([
				{
					type: 'add',
					path: 'src/shared/lib/hooks/use-{{kebabCase name}}.ts',
					templateFile: 'plop/templates/hook/use-hook.ts.hbs',
				},
				{
					type: 'modify',
					path: barrel,
					transform: (content, data) =>
						insertBeforeMarker(
							content,
							'// plop:hook',
							`export * from './use-${kebab(data.name)}';`,
							barrel,
						),
				},
			]);
		},
	});

	/* @x cross-import ─────────────────────────────────────────────────────── */
	plop.setGenerator('x', {
		description: 'entity @x cross-import API',
		prompts: [
			{
				type: 'input',
				name: 'producer',
				message: 'Producer entity (kebab-case, must exist):',
				validate: entityExists,
			},
			{
				type: 'input',
				name: 'consumer',
				message: 'Consumer entity name (kebab-case):',
				validate: kebabValidate,
			},
		],
		actions: () =>
			withFix([
				{
					type: 'add',
					path: 'src/entities/{{kebabCase producer}}/@x/{{kebabCase consumer}}.ts',
					templateFile: 'plop/templates/x/x.ts.hbs',
				},
			]),
	});

	/* endpoint ────────────────────────────────────────────────────────────── */
	plop.setGenerator('endpoint', {
		description: 'add an RTK Query endpoint + consumer hook to an entity',
		prompts: [
			{
				type: 'input',
				name: 'entity',
				message: 'Entity (kebab-case, must exist):',
				validate: entityExists,
			},
			{
				type: 'input',
				name: 'name',
				message: 'Endpoint name (kebab-case, e.g. get-jobs):',
				validate: kebabValidate,
			},
			{
				type: 'list',
				name: 'kind',
				message: 'Kind (infinite: a cursor list; a mutation is a POST):',
				choices: ENDPOINT_KINDS,
				default: 'query',
			},
		],
		actions: (data) => {
			const base = `src/entities/${kebab(data.entity)}`;
			const apiFile = `${base}/api/${kebab(data.entity)}.ts`;
			const modelIndex = `${base}/model/index.ts`;
			const hookFile = `${base}/model/use-${kebab(data.name)}.ts`;
			const names = {
				apiVar: `${camel(data.entity)}Api`,
				endpoint: camel(data.name),
				hook: `use${pascal(data.name)}${RTK_HOOK_SUFFIX[data.kind]}`,
			};

			// Every check runs before the first write, so a refused run leaves
			// the entity untouched rather than half-edited.
			for (const file of [apiFile, modelIndex]) {
				if (!existsSync(file)) throw new Error(`${file} doesn't exist.`);
			}
			if (existsSync(hookFile)) {
				throw new Error(`${hookFile} already exists.`);
			}
			assertEndpointAnchors(readFileSync(apiFile, 'utf8'), names, apiFile);
			if (!readFileSync(modelIndex, 'utf8').includes('// plop:model')) {
				throw markerMissing(modelIndex, '// plop:model');
			}

			const tagType = pascal(data.entity);
			const snippet = plop.renderString(
				readFileSync(
					`plop/templates/endpoint/endpoint-${data.kind}.ts.hbs`,
					'utf8',
				),
				{
					...data,
					tagType: readTagTypes().includes(tagType) ? tagType : null,
				},
			);

			return withFix([
				{
					type: 'modify',
					path: apiFile,
					transform: (content) =>
						injectEndpoint(content, data.kind, names, snippet, apiFile),
				},
				{
					type: 'add',
					path: hookFile,
					templateFile: `plop/templates/endpoint/use-${data.kind}.ts.hbs`,
				},
				{
					type: 'modify',
					path: modelIndex,
					transform: (content) =>
						insertBeforeMarker(
							content,
							'// plop:model',
							`export * from './use-${kebab(data.name)}';`,
							modelIndex,
						),
				},
			]);
		},
	});

	/* redux-slice ─────────────────────────────────────────────────────────── */
	plop.setGenerator('redux-slice', {
		description:
			'Redux slice in a feature + its root-reducer entry (not used here: write slices by hand)',
		prompts: [
			{
				type: 'input',
				name: 'name',
				message: 'Feature/slice name (kebab-case):',
				validate: kebabValidate,
			},
		],
		actions: () => {
			const base = 'src/features/{{kebabCase name}}';
			const rootReducer = 'src/app/store/root-reducer.ts';
			return withFix([
				{
					type: 'add',
					path: `${base}/index.ts`,
					templateFile: 'plop/templates/redux-slice/index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/model/index.ts`,
					templateFile: 'plop/templates/redux-slice/model-index.ts.hbs',
				},
				{
					type: 'add',
					path: `${base}/model/{{kebabCase name}}.slice.ts`,
					templateFile: 'plop/templates/redux-slice/slice.ts.hbs',
				},
				{
					type: 'modify',
					path: rootReducer,
					transform: (content, data) => {
						const key = camel(data.name);
						const withImport = addImportLine(
							content,
							`import { ${key}Reducer } from '@/features/${kebab(data.name)}';`,
							rootReducer,
						);
						return insertBeforeMarker(
							withImport,
							'// plop:reducer',
							`${key}: ${key}Reducer,`,
							rootReducer,
						);
					},
				},
			]);
		},
	});

	/* test ────────────────────────────────────────────────────────────────── */
	plop.setGenerator('test', {
		description:
			'colocated test: a component under jsdom, or server code under node',
		prompts: [
			{
				type: 'input',
				name: 'path',
				message:
					'Source path under src, no extension (e.g. shared/ui/button/button):',
				validate: (v) =>
					existsSync(`src/${v}.ts`) ||
					existsSync(`src/${v}.tsx`) ||
					`No src/${v}.ts or .tsx: give the path under src, without the extension`,
			},
			{
				type: 'input',
				name: 'export',
				message: 'Exported name under test (e.g. Button):',
				validate: (v) =>
					/^[A-Za-z_$][\w$]*$/.test(v) || 'An identifier, e.g. Button',
			},
			{
				type: 'optional',
				name: 'environment',
				message:
					'Environment: jsdom (a component) or node (route handlers, proxy.ts):',
				default: 'jsdom',
				validate: (v) => ['jsdom', 'node'].includes(v) || 'jsdom or node',
			},
		],
		actions: (data) =>
			withFix([
				data.environment === 'node'
					? {
							type: 'add',
							path: 'src/{{path}}.test.ts',
							templateFile: 'plop/templates/test/test-node.ts.hbs',
						}
					: {
							type: 'add',
							path: 'src/{{path}}.test.tsx',
							templateFile: 'plop/templates/test/test.tsx.hbs',
						},
			]),
	});
}
