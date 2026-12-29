import { block, defineConfig, layout } from '#lib/index.ts';
import { article } from './blocks/article.ts';
import Article from './blocks/Article.svelte';
import { cta } from './blocks/cta.ts';
import Cta from './blocks/Cta.svelte';
import { event } from './blocks/event.ts';
import Event from './blocks/Event.svelte';
import { hero } from './blocks/hero.ts';
import Hero from './blocks/Hero.svelte';
import { main } from './layouts/main.ts';
import Main from './layouts/Main.svelte';

export default defineConfig({
	blocks: [block(hero, Hero), block(cta, Cta), block(event, Event), block(article, Article)],
	layouts: [layout(main, Main)]
});
