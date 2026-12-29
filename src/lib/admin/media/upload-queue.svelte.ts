interface Upload {
	id: number;
	file: File;
	error?: string;
}

/** Converting images is hard work for the server, so the others wait. */
const AT_ONCE = 2;

/** Files that are being uploaded or failed. `UploadTasks` sends them. */
export class UploadQueue {
	uploads = $state.raw<Upload[]>([]);
	readonly unfinished = $derived(this.uploads.filter(({ error }) => !error));
	readonly active = $derived(this.unfinished.slice(0, AT_ONCE));

	#nextId = 0;

	/** With an error, the files are only listed. */
	add(files: File[], error?: string): void {
		this.uploads = [...this.uploads, ...files.map((file) => ({ id: this.#nextId++, file, error }))];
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
