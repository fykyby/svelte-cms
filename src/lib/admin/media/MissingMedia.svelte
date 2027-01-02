<script lang="ts">
	import { isHiddenMedia } from '../../remote/admin-media.remote.js';

	let { id, kind }: { id: string; kind: 'image' | 'file' } = $props();
</script>

<!-- Why there is no file, as a sentence. -->
{(await isHiddenMedia(id))
	? `This ${kind} is private, and your role doesn't let you see it.`
	: `This ${kind} was deleted.`}
