<script lang="ts">
	import config from '../../../../cms/config.ts';
	import { CmsAdmin } from '#lib/index.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<CmsAdmin {config} path={params.path} />
