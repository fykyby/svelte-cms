// Adds the showcase's example content: `npm run db:seed`.
// Vite loads the modules, as plain Node can't resolve all of them.
import { createServer, type Plugin } from 'vite';

/** Seeding shows no components, and compiling them with everything they import takes long. */
const withoutComponents: Plugin = {
	name: 'without-components',
	enforce: 'pre',
	resolveId: (id) => (id.endsWith('.svelte') ? '\0no-component' : undefined),
	load: (id) => (id === '\0no-component' ? 'export default undefined' : undefined)
};

const server = await createServer({
	server: { middlewareMode: true, hmr: false, watch: null },
	appType: 'custom',
	plugins: [withoutComponents],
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
