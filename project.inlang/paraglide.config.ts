import { defineConfig } from '@inlang/paraglide-js';

// Used by Vite and by `bun run messages`.
export default defineConfig({
	outdir: './src/lib/paraglide',
	// The server finds the language in its own way, for each request (`server/language.ts`).
	strategy: ['cookie', 'baseLocale'],
	// Apps can use Paraglide too, with its usual cookie.
	cookieName: 'cms-language',
	// One file for each language. Vite's builds would otherwise keep the messages in memory only.
	outputStructure: 'locale-modules',
	emitTsDeclarations: true,
	// npm would leave the folder out of the package.
	emitGitIgnore: false,
	emitPrettierIgnore: false,
	emitReadme: false
});
