<script lang="ts">
	import { Link, Table } from '@fykyby/svelte-ui';
	import { layoutEditorPath } from '../../core/paths.js';
	import { listLayouts } from '../../remote/admin-layouts.remote.js';
	import AdminPage from '../AdminPage.svelte';
	import StatusBadge from '../StatusBadge.svelte';

	const layouts = $derived(await listLayouts());
</script>

<AdminPage title="Layouts">
	<div class="overflow-hidden rounded-card glass">
		<Table.Root>
			<Table.Header>
				<Table.Row>
					<Table.Head>Name</Table.Head>
					<Table.Head class="text-right">Status</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each layouts as { name, label, status } (name)}
					<Table.Row>
						<Table.Cell class="w-full max-w-0">
							<!-- As tall as the button in the rows of other tables. -->
							<div class="flex min-h-10 items-center">
								<Link.Root
									href={layoutEditorPath(name)}
									variant="subtle"
									class="truncate font-medium"
								>
									{label}
								</Link.Root>
							</div>
						</Table.Cell>
						<Table.Cell class="text-right"><StatusBadge {status} /></Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	</div>
</AdminPage>
