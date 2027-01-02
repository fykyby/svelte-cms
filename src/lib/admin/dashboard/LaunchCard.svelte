<script lang="ts">
	import { Button, Card, ItemList, Link } from '@fykyby/svelte-ui';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import { m } from '../../paraglide/messages.js';
	import { SITE_SETTINGS_PATH } from '../../core/paths.js';
	import { getLaunchChecks } from '../../remote/admin-site-settings.remote.js';

	/** The list in the site settings has the rest. */
	const MAX_CHECKS = 4;
	/** What is still missing before visitors come. Only for those who can change the site settings. */
	const checks = $derived(await getLaunchChecks());
	const missing = $derived(checks.filter(({ done }) => !done));
</script>

<Card.Root>
	<Card.Header>
		<Card.Title level={2}>{m.launch_checklist()}</Card.Title>
		<Card.Description>
			{m.are_done({ done: checks.length - missing.length, total: checks.length })}
		</Card.Description>
		<Card.Action>
			<Button.Root href={SITE_SETTINGS_PATH} variant="outline" size="sm">
				{m.site_settings_link()}
			</Button.Root>
		</Card.Action>
	</Card.Header>
	<Card.Content>
		{#if missing.length}
			<ItemList.Root>
				{#each missing.slice(0, MAX_CHECKS) as { label, text, elsewhere } (label)}
					<ItemList.Item>
						<ItemList.Media>
							<CircleAlertIcon class="size-5 text-warning-text" aria-label={m.to_do()} />
						</ItemList.Media>
						<ItemList.Content>
							<ItemList.Title href={elsewhere?.href ?? SITE_SETTINGS_PATH}>{label}</ItemList.Title>
							<ItemList.Description class="break-words">{text}</ItemList.Description>
						</ItemList.Content>
					</ItemList.Item>
				{/each}
			</ItemList.Root>
			{#if missing.length > MAX_CHECKS}
				<p>
					<Link.Root href={SITE_SETTINGS_PATH}>
						{m.more_of_them({ count: missing.length - MAX_CHECKS })}
					</Link.Root>
				</p>
			{/if}
		{:else}
			<p class="flex items-center gap-2 text-muted-foreground">
				<CircleCheckIcon class="size-5 text-success-text" />
				{m.the_site_is_ready_for_visitors()}
			</p>
		{/if}
	</Card.Content>
</Card.Root>
