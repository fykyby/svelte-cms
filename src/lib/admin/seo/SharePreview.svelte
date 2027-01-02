<script lang="ts">
	import { page } from '$app/state';
	import { m } from '../../paraglide/messages.js';
	import { SHARE_IMAGE } from '../../core/media.js';
	import { getMedia } from '../../remote/admin-media.remote.js';
	import { getSharing } from '../../remote/admin-site-settings.remote.js';

	interface Props {
		title: string;
		description: string;
		/** The id of the page's own image. Empty for the one of the site. */
		image: string;
	}

	/** About how a link to a page looks in apps, while its settings are typed. */
	let { title, description, image }: Props = $props();

	// Not awaited, so that the form never waits for them.
	const site = $derived(getSharing());
	const own = $derived(image ? getMedia(image) : undefined);
	// While the page's own image loads, that of the site would only flash.
	const shown = $derived(own && !own.current && own.loading ? undefined : own?.current?.image);
	const picture = $derived(shown ?? (own?.loading ? undefined : site.current?.image));
</script>

<section class="grid grid-cols-1 gap-2" aria-label={m.shared_link_preview()}>
	<p class="text-subhead font-medium">{m.as_a_shared_link()}</p>
	<div class="overflow-hidden rounded-panel border">
		{#if picture}
			<img
				src={picture.src}
				alt=""
				class="w-full border-b bg-fill object-cover"
				style:aspect-ratio="{SHARE_IMAGE.width} / {SHARE_IMAGE.height}"
			/>
		{/if}
		<div class="grid grid-cols-1 gap-1 p-4">
			<p class="truncate text-footnote text-muted-foreground">
				{site.current?.siteName || page.url.host}
			</p>
			<p class="truncate font-medium">{title.trim() || m.no_title_yet()}</p>
			{#if description.trim()}
				<p class="line-clamp-2 text-footnote break-words text-muted-foreground">{description}</p>
			{/if}
		</div>
	</div>
	<p class="text-footnote text-muted-foreground">
		{picture ? m.every_app_shows_it_a_little_differently() : m.links_without_an_image_are_easy_to()}
	</p>
</section>
