import type { EmailSender } from './sender.js';

const TIMEOUT_MS = 15_000;

export interface ResendOptions {
	apiKey: string;
	/** The sender, on a domain that is verified in Resend. Like `My site <cms@example.com>`. */
	from: string;
}

/** Sends emails through Resend. */
export function resend(options: ResendOptions): EmailSender {
	for (const name of ['apiKey', 'from'] as const) {
		if (!options[name]) throw new Error(`resend: \`${name}\` is empty`);
	}

	const { apiKey, from } = options;

	return {
		async send({ replyTo, ...message }) {
			const response = await fetch('https://api.resend.com/emails', {
				method: 'POST',
				headers: {
					authorization: `Bearer ${apiKey}`,
					'content-type': 'application/json',
					// Resend refuses requests without one.
					'user-agent': 'svelte-cms'
				},
				body: JSON.stringify({ from, ...message, reply_to: replyTo }),
				signal: AbortSignal.timeout(TIMEOUT_MS)
			});

			if (!response.ok) {
				const details = (await response.text().catch(() => '')).slice(0, 500);
				throw new Error(`Resend could not send the email: ${response.status} ${details}`);
			}
		}
	};
}
