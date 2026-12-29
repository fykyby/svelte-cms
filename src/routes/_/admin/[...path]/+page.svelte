<script lang="ts">
	import { CmsAdmin } from '#lib/index.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<CmsAdmin path={params.path} />
