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

	const { DATABASE_URL = '', BETTER_AUTH_SECRET = '', ORIGIN = '' } = process.env;
	await seed({ databaseUrl: DATABASE_URL, secret: BETTER_AUTH_SECRET, origin: ORIGIN });
	console.log('Showcase content saved');
} finally {
	await server.close();
}
