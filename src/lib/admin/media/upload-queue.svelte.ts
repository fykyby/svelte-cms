import type { MediaAccess } from '../../core/media.js';

interface Upload {
	id: number;
	file: File;
	access: MediaAccess;
	error?: string;
}

/** Converting images is hard work for the server, so the others wait. */
const AT_ONCE = 2;

/** Files that are being uploaded or failed. `UploadTasks` sends them. */
export class UploadQueue {
	uploads = $state.raw<Upload[]>([]);
	readonly unfinished = $derived(this.uploads.filter(({ error }) => !error));
	readonly active = $derived(this.unfinished.slice(0, AT_ONCE));

	/** Who can open the files that are added next. */
	access = $state<MediaAccess>('public');

	#nextId = 0;

	constructor(access: MediaAccess = 'public') {
		this.access = access;
	}

	/** With an error, the files are only listed. */
	add(files: File[], error?: string): void {
		this.uploads = [
			...this.uploads,
			...files.map((file) => ({ id: this.#nextId++, file, access: this.access, error }))
		];
	}

	remove(id: number): void {
		this.uploads = this.uploads.filter((upload) => upload.id !== id);
	}

	fail(id: number, error: string): void {
		this.uploads = this.uploads.map((upload) => (upload.id === id ? { ...upload, error } : upload));
	}

	clearFailed(): void {
		this.uploads = this.unfinished;
	}
}
