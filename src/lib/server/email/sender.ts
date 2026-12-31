export interface EmailMessage {
	to: string;
	subject: string;
	text: string;
	html: string;
	/** Who gets the answer, if that isn't the sender. */
	replyTo?: string;
}

/** Sends the CMS's emails: `smtp(…)`, `resend(…)`, `logEmails()`, or one the app writes itself. */
export interface EmailSender {
	/** Throws if the email couldn't be sent. */
	send(message: EmailMessage): Promise<void>;
}
