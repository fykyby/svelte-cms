/** What is kept of an answer, to send it again. The content of a page has no headers. */
export interface KeptPage {
	body: Uint8Array<ArrayBuffer>;
	headers: [string, string][];
}

interface Entry extends KeptPage {
	size: number;
	/** When it was made, in milliseconds. */
	at: number;
}

export type PageMemory = ReturnType<typeof createPageMemory>;

/** Roughly what an entry needs besides its body, for its headers and address. */
const OVERHEAD = 2048;

/**
 * Keeps finished pages by their address, up to `maxBytes`. All of them belong to one version of the
 * content: what is older is thrown out.
 */
export function createPageMemory(maxBytes: number) {
	/** The one that was used last is at the end. */
	const entries = new Map<string, Entry>();
	let bytes = 0;
	let current = 0;

	function remove(key: string) {
		bytes -= entries.get(key)?.size ?? 0;
		entries.delete(key);
	}

	/** Whether it is the current version. A request that took longer can still have an older one. */
	function follow(version: number): boolean {
		if (version > current) {
			entries.clear();
			bytes = 0;
			current = version;
		}
		return version === current;
	}

	return {
		/** A page that isn't older than `maxAge` milliseconds. */
		find(key: string, version: number, maxAge: number): KeptPage | undefined {
			if (!follow(version)) return;
			const entry = entries.get(key);
			if (!entry) return;
			if (Date.now() - entry.at >= maxAge) {
				remove(key);
				return;
			}
			entries.delete(key);
			entries.set(key, entry);
			return entry;
		},

		/** `version` is from before the page was made, as the content can change in the meantime. */
		keep(key: string, version: number, page: KeptPage): void {
			if (!follow(version)) return;
			const size = page.body.byteLength + OVERHEAD;
			remove(key);
			if (size > maxBytes) return;
			entries.set(key, { ...page, size, at: Date.now() });
			bytes += size;
			for (const oldest of entries.keys()) {
				if (bytes <= maxBytes) break;
				remove(oldest);
			}
		},

		getInfo: (version: number) =>
			follow(version) ? { entries: entries.size, bytes } : { entries: 0, bytes: 0 },

		clear(): void {
			entries.clear();
			bytes = 0;
		}
	};
}
