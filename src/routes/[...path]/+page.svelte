<script lang="ts">
	import config from '../../cms/config.ts';
	import { CmsPage } from '#lib/index.ts';
	import type { PageProps } from './$types';

	let { params }: PageProps = $props();
</script>

<CmsPage {config} path={params.path} />
