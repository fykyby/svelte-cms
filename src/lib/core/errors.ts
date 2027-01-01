/** What an error is about, for the built-in pages. */
export interface ErrorText {
	title: string;
	text: string;
}

/** What visitors can do about an error. Never says what went wrong inside. */
export function describeError(status: number): ErrorText {
	switch (status) {
		case 401:
		case 403:
			return { title: "You can't open this page", text: "Your account doesn't have access to it." };
		case 404:
			return {
				title: 'Page not found',
				text: 'It may have moved, or the address has a typo.'
			};
		case 410:
			return { title: 'This page is gone', text: 'It was removed and has no new address.' };
		default:
			return status < 500
				? {
						title: "This didn't work",
						text: 'Check the address, or start again from the home page.'
					}
				: { title: 'Something went wrong', text: 'Please try again in a moment.' };
	}
}
