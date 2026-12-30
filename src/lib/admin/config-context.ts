import { getContext, setContext } from 'svelte';
import type { CmsConfig } from '../core/config.js';

const KEY = Symbol('config');

/** Gives the config to fields that need it, however deep they are in a form. */
export const provideConfig = (get: () => CmsConfig): (() => CmsConfig) => setContext(KEY, get);

export const getConfig = (): CmsConfig => getContext<() => CmsConfig>(KEY)();
