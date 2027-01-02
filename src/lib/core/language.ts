import * as v from 'valibot';
import { baseLocale, cookieName, getLocale, isLocale, locales } from '../paraglide/runtime.js';

/** A language of the admin panel. The content of the site has nothing to do with it. */
export type Language = (typeof locales)[number];

export const LANGUAGES: readonly Language[] = locales;
export const DEFAULT_LANGUAGE: Language = baseLocale;

/** What the browser knows the language from. The server writes it, so that both always agree. */
export const LANGUAGE_COOKIE: string = cookieName;

/** In their own language, for those who don't understand the current one. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', pl: 'Polski' };

export const isLanguage = (value: unknown): value is Language => isLocale(value);

/** The language that the admin panel is shown in now. */
export const getLanguage = (): Language => getLocale();

export const languageSchema = v.object({ language: v.picklist(LANGUAGES) });

/** The first language of a browser that the admin panel has, from its `Accept-Language` header. */
export function readAcceptedLanguage(header: string | null): Language | undefined {
	return (header ?? '')
		.split(',')
		.map((part) => {
			const [tag = '', ...parameters] = part.trim().toLowerCase().split(';');
			const quality = parameters.map((parameter) => /^\s*q=([\d.]+)/.exec(parameter)?.[1]);
			return { code: tag.split('-')[0], weight: Number(quality.find(Boolean) ?? 1) };
		})
		.filter(({ weight }) => weight > 0)
		.sort((a, b) => b.weight - a.weight)
		.map(({ code }) => code)
		.find(isLanguage);
}
