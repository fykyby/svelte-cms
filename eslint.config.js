import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	ts.configs.recommendedTypeChecked,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: {
			parserOptions: { projectService: true },
			globals: { ...globals.browser, ...globals.node }
		},
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		// What the admin panel shows comes from `messages`, so that it is in every language.
		files: ['src/lib/admin/**/*.svelte', 'src/lib/admin/**/*.ts'],
		ignores: ['**/*.spec.ts', 'src/lib/admin/kit-strings.ts'],
		rules: {
			'no-restricted-syntax': [
				'error',
				...[
					// Names that are the same everywhere are fine.
					'SvelteElement > SvelteText[value=/\\p{L}{2}/u]:not([value=/^\\W*(CMS|TXT|TTL)\\W*$/])',
					'SvelteAttribute[key.name=/^(aria-label|aria-description|title|label|name|description|placeholder|alt|action|caption|dismissLabel|none)$/] > SvelteLiteral[value=/^\\W*\\p{Lu}?\\p{Ll}+ \\p{Ll}|^\\p{Lu}\\p{Ll}/u]',
					"CallExpression[callee.object.name='toast'] > :matches(Literal, TemplateLiteral)",
					"Literal[value=/^\\p{Lu}[\\p{Ll}'’]+ \\p{Ll}/u]",
					'Literal[value=/^(Yes|No|On|Off|None|All)$/]',
					'TemplateElement[value.cooked=/^\\p{Lu}\\p{Ll}+ |\\p{Ll}{2} \\p{Ll}{2,}$/u]'
				].map((selector) => ({
					selector,
					message: 'Add this text to messages/en.json and the other languages, and use `m`.'
				}))
			]
		}
	},
	{
		// Override or add rule settings here, such as:
		// 'svelte/button-has-type': 'error'
		rules: {}
	}
);
