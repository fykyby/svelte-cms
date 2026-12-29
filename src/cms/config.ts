import { block, defineConfig, layout } from '#lib/index.ts';
import { cta } from './blocks/cta.ts';
import Cta from './blocks/Cta.svelte';
import { hero } from './blocks/hero.ts';
import Hero from './blocks/Hero.svelte';
import { main } from './layouts/main.ts';
import MainLayout from './layouts/MainLayout.svelte';

export default defineConfig({
	blocks: [block(hero, Hero), block(cta, Cta)],
	layouts: [layout(main, MainLayout)]
});
