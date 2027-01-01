<script lang="ts">
	import { Prose } from '@fykyby/svelte-ui';
	import { readLinkTarget, toLink } from '../../core/links.js';
	import {
		findImageIds,
		findLinks,
		showRichText,
		type StoredRichText
	} from '../../core/rich-text.js';
	import { getLinkTarget } from '../../remote/admin-links.remote.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import RichText from '../../site/RichText.svelte';

	let { value }: { value: StoredRichText } = $props();

	const files = $derived(await Promise.all(findImageIds(value).map((id) => getMedia(id))));
	/** Of the pages and items that links lead to. Typed addresses need none. */
	const paths = $derived(
		await Promise.all(
			findLinks(value).flatMap((link) => {
				const target = readLinkTarget(link);
				if (!target) return [];
				const page = toLink({ kind: target.kind, id: target.id });
				return [getLinkTarget(page).then((found) => [page, found?.path ?? ''] as const)];
			})
		)
	);
	const shown = $derived(
		showRichText(
			value,
			new Map(files.flatMap((file) => (file ? [[file.id, file]] : []))),
			new Map(paths)
		)
	);
</script>

<!-- Looks like the editor for it. -->
<Prose.Root class="max-w-none text-foreground [&_li>p]:m-0"><RichText value={shown} /></Prose.Root>
