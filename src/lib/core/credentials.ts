import * as v from 'valibot';

export const MIN_PASSWORD_LENGTH = 9;

const name = v.pipe(v.string('Enter your name'), v.trim(), v.nonEmpty('Enter your name'));

export const emailSchema = v.pipe(
	v.string('Enter your email address'),
	v.trim(),
	v.nonEmpty('Enter your email address'),
	v.email('Enter a valid email address')
);

const password = v.pipe(v.string('Enter your password'), v.nonEmpty('Enter your password'));

export const newPassword = v.pipe(
	v.string('Choose a password'),
	v.minLength(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`),
	v.maxLength(128, 'Use at most 128 characters')
);

// The underscore tells SvelteKit not to send the password back with a form that has errors.

export const signInSchema = v.object({ email: emailSchema, _password: password });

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
