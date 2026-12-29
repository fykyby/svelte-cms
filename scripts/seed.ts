// Adds the showcase's example content: `npm run db:seed`.
// Vite loads the modules, as plain Node can't import Svelte components.
import { createServer } from 'vite';

const server = await createServer({
	server: { middlewareMode: true, hmr: false, watch: null },
	appType: 'custom',
	logLevel: 'error'
});

try {
	const { seed } = (await server.ssrLoadModule(
		'/scripts/showcase-content.ts'
	)) as typeof import('./showcase-content.ts');

	await seed(process.env.DATABASE_URL ?? '');
	console.log('Showcase content saved');
} finally {
	await server.close();
}
