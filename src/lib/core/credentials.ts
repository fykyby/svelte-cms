import * as v from 'valibot';
import { m } from '../paraglide/messages.js';

export const MIN_PASSWORD_LENGTH = 9;

const name = v.pipe(v.string(m.enter_your_name), v.trim(), v.nonEmpty(m.enter_your_name));

export const emailSchema = v.pipe(
	v.string(m.enter_your_email_address),
	v.trim(),
	v.nonEmpty(m.enter_your_email_address),
	v.email(m.enter_a_valid_email_address)
);

const password = v.pipe(v.string(m.enter_your_password), v.nonEmpty(m.enter_your_password));

export const newPassword = v.pipe(
	v.string(m.choose_a_password),
	v.minLength(MIN_PASSWORD_LENGTH, () =>
		m.use_at_least_characters({ minPasswordLength: MIN_PASSWORD_LENGTH })
	),
	v.maxLength(128, m.use_at_most_128_characters)
);

// The underscore tells SvelteKit not to send the password back with a form that has errors.

/** From the authenticator app, or one of the backup codes. Apps often show theirs with a space. */
const code = v.pipe(
	v.string(m.enter_the_code),
	v.transform((typed) => typed.replace(/\s/g, '')),
	v.nonEmpty(m.enter_the_code)
);

/** What someone needs to add their account to an authenticator app. All of it is only shown once. */
export interface TwoFactorSetup {
	/** For a QR code, which the app scans. */
	uri: string;
	/** The same secret, to type into the app. */
	secret: string;
	/** Each works once instead of a code from the app, such as when the phone is lost. */
	backupCodes: string[];
}

export const signInSchema = v.object({ email: emailSchema, _password: password });

export const signInCodeSchema = v.object({ _code: code });

export const signUpSchema = v.object({
	name,
	email: emailSchema,
	_password: newPassword
});

export const forgotPasswordSchema = v.object({ email: emailSchema });

export const resetPasswordSchema = v.object({ _token: v.string(), _password: newPassword });

export const acceptInvitationSchema = v.object({
	_token: v.string(),
	name,
	_password: newPassword
});

export const changeNameSchema = v.object({ name });

export const changeEmailSchema = v.object({ email: emailSchema });

export const confirmEmailSchema = v.object({ _token: v.string(), _password: password });

export const changePasswordSchema = v.object({
	_currentPassword: password,
	_newPassword: newPassword
});

/** For what the signed-in user can only do with their password. */
export const passwordSchema = v.object({ _password: password });
