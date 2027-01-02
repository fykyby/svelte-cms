<script lang="ts">
	import { m } from '../../paraglide/messages.js';
	import { isHiddenMedia } from '../../remote/admin-media.remote.js';

	let { id, kind }: { id: string; kind: 'image' | 'file' } = $props();
</script>

<!-- Why there is no file, as a sentence. -->
{(await isHiddenMedia(id)) ? m.this_is_private_to_you({ kind }) : m.this_file_was_deleted({ kind })}
