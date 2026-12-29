import { createTransport } from 'nodemailer';
import type { EmailSender } from './sender.js';

export interface SmtpOptions {
	host: string;
	/** The sender, such as `cms@example.com` or `My site <cms@example.com>`. */
	from: string;
	/** Defaults to 587. */
	port?: number;
	/** Encrypts from the start. On by default for port 465; others switch to it if the server can. */
	secure?: boolean;
	/** Leave out for a server without a login. */
	user?: string;
	password?: string;
}

/** Sends emails through an SMTP server. */
export function smtp(options: SmtpOptions): EmailSender {
	for (const name of ['host', 'from'] as const) {
		if (!options[name]) throw new Error(`smtp: \`${name}\` is empty`);
	}

	const { host, from, user, password = '', port = 587, secure = port === 465 } = options;
	if (!Number.isInteger(port) || port < 1 || port > 65_535) {
		throw new Error('smtp: `port` is not a port number');
	}

	const transport = createTransport({
		host,
		port,
		secure,
		auth: user ? { user, pass: password } : undefined
	});

	return {
		async send(message) {
			await transport.sendMail({ from, ...message });
		}
	};
}
