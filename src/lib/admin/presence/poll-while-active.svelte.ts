import { untrack } from 'svelte';

/** A tab that nobody has touched for this long stops, or it would never be logged out. */
const IDLE_AFTER = 30 * 60 * 1000;

/**
 * Calls `poll` now and then every few milliseconds, for as long as the component is there. Not while
 * the tab is hidden: it catches up once it is back. If `poll` returns true, something is still going
 * on, so the tab isn't idle. It isn't told about errors, as the next try may work.
 */
export function pollWhileActive(poll: () => Promise<boolean>, interval: number): void {
	$effect(() => {
		let activeAt = Date.now();
		let busy = false;
		let stopped = false;

		const isIdle = () => Date.now() - activeAt > IDLE_AFTER;

		async function run() {
			if (busy || stopped || document.hidden || isIdle()) return;
			busy = true;
			try {
				if (await poll()) activeAt = Date.now();
			} catch {
				// Offline, or logged out. Saving says so.
			} finally {
				busy = false;
			}
		}

		function wake() {
			const wasIdle = isIdle();
			activeAt = Date.now();
			if (wasIdle) void run();
		}

		function show() {
			if (!document.hidden) activeAt = Date.now();
			void run();
		}

		untrack(() => void run());
		const timer = setInterval(() => void run(), interval);
		document.addEventListener('visibilitychange', show);
		window.addEventListener('pointerdown', wake);
		window.addEventListener('keydown', wake);

		return () => {
			stopped = true;
			clearInterval(timer);
			document.removeEventListener('visibilitychange', show);
			window.removeEventListener('pointerdown', wake);
			window.removeEventListener('keydown', wake);
		};
	});
}
