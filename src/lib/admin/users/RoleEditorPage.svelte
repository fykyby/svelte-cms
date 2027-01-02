<script lang="ts">
	import { getRole } from '../../remote/admin-roles.remote.js';
	import RoleEditor from './RoleEditor.svelte';

	let { id }: { id: string } = $props();

	const role = $derived(await getRole(id));
</script>

{#key role.id}<RoleEditor {role} />{/key}
