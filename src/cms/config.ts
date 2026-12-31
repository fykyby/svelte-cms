import { block, defineConfig, layout } from '#lib/index.ts';
import { account } from './blocks/account.ts';
import Account from './blocks/Account.svelte';
import { article } from './blocks/article.ts';
import Article from './blocks/Article.svelte';
import { cards } from './blocks/cards.ts';
import Cards from './blocks/Cards.svelte';
import { contact } from './blocks/contact.ts';
import Contact from './blocks/Contact.svelte';
import { cta } from './blocks/cta.ts';
import Cta from './blocks/Cta.svelte';
import { event } from './blocks/event.ts';
import Event from './blocks/Event.svelte';
import { hero } from './blocks/hero.ts';
import Hero from './blocks/Hero.svelte';
import { readNext } from './blocks/read-next.ts';
import ReadNext from './blocks/ReadNext.svelte';
import { categories } from './collections/categories.ts';
import { lessons } from './collections/lessons.ts';
import { messages } from './collections/messages.ts';
import { posts } from './collections/posts.ts';
import { sections } from './collections/sections.ts';
import { series } from './collections/series.ts';
import { tags } from './collections/tags.ts';
import { topics } from './collections/topics.ts';
import { main } from './layouts/main.ts';
import Main from './layouts/Main.svelte';

export default defineConfig({
	blocks: [
		block(hero, Hero),
		block(cta, Cta),
		block(event, Event),
		block(article, Article),
		block(cards, Cards),
		block(readNext, ReadNext),
		block(contact, Contact),
		block(account, Account)
	],
	layouts: [layout(main, Main)],
	collections: [posts, categories, tags, series, lessons, topics, sections, messages]
});
