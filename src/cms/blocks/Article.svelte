<script lang="ts">
	import { Article } from '@fykyby/svelte-ui';
	import { RichText, type BlockProps } from '#lib/index.ts';
	import type { article } from './article.ts';

	let { title, body }: BlockProps<typeof article> = $props();
</script>

<Article.Root title={title || undefined}>
	<RichText value={body} width={688} />
</Article.Root>
