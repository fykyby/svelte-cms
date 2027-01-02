import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

// A generated folder is easily left out of a package: a `.gitignore` inside it is enough. Nothing else
// notices, as the showcase reads it from `src`.

interface Packed {
	files: { path: string }[];
}

const output = execFileSync('npm pack --dry-run --json --ignore-scripts', {
	encoding: 'utf8',
	shell: true,
	maxBuffer: 1024 * 1024 * 64,
	stdio: ['ignore', 'pipe', 'ignore']
});
// An array in older versions of npm, and since npm 12 an object with the names of the packages.
const [packed] = Object.values(JSON.parse(output) as Record<string, Packed>);
const files = new Set(packed?.files.map(({ path }) => path));

const missing = readdirSync('dist', { recursive: true, withFileTypes: true })
	.filter((entry) => entry.isFile() && !/\.(test|spec)\./.test(entry.name))
	.map(({ parentPath, name }) => `${parentPath}/${name}`.replaceAll('\\', '/'))
	.filter((path) => !files.has(path));

if (!files.size || missing.length) {
	console.error(`The package leaves out ${missing.length} files:`, missing.slice(0, 10));
	process.exit(1);
}
console.log(`The package has all ${files.size} files.`);
