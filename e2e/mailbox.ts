import { createServer, type Server } from 'node:net';

/** The app under test sends its emails here. */
export const SMTP_PORT = 4174;

export interface Mailbox {
	/** Every email so far, with its headers. */
	emails: string[];
	close: () => Promise<void>;
}

/** Stands in for an SMTP server, and keeps the emails it gets. */
export async function openMailbox(): Promise<Mailbox> {
	const emails: string[] = [];

	const server: Server = createServer((socket) => {
		let received = '';
		let readsEmail = false;

		socket.on('error', () => {});
		socket.write('220 mailbox\r\n');
		socket.on('data', (chunk) => {
			received += chunk.toString();

			for (;;) {
				const separator = readsEmail ? '\r\n.\r\n' : '\r\n';
				const end = received.indexOf(separator);
				if (end === -1) return;

				const text = received.slice(0, end);
				received = received.slice(end + separator.length);

				if (readsEmail) {
					// Lines that start with a dot are sent with another one before it.
					emails.push(decodeQuotedPrintable(text.replace(/^\.\./gm, '.')));
					readsEmail = false;
					socket.write('250 OK\r\n');
				} else if (/^DATA/i.test(text)) {
					readsEmail = true;
					socket.write('354 Go on\r\n');
				} else if (/^QUIT/i.test(text)) {
					socket.end('221 Bye\r\n');
				} else {
					socket.write('250 OK\r\n');
				}
			}
		});
	});

	await new Promise<void>((done, fail) => {
		server.once('error', fail).listen(SMTP_PORT, '127.0.0.1', done);
	});

	return { emails, close: () => new Promise((done) => server.close(() => done())) };
}

function decodeQuotedPrintable(text: string): string {
	return text
		.replace(/=\r\n/g, '')
		.replace(/=([\dA-F]{2})/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
}
