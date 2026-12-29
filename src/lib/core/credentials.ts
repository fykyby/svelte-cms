import * as v from 'valibot';

const email = v.pipe(
	v.string('Enter your email address'),
	v.trim(),
	v.nonEmpty('Enter your email address'),
	v.email('Enter a valid email address')
);

// The underscore tells SvelteKit not to send the password back with a form that has errors.

export const signInSchema = v.object({
	email,
	_password: v.pipe(v.string('Enter your password'), v.nonEmpty('Enter your password'))
});

export const signUpSchema = v.object({
	name: v.pipe(v.string('Enter your name'), v.trim(), v.nonEmpty('Enter your name')),
	email,
	_password: v.pipe(
		v.string('Choose a password'),
		v.minLength(12, 'Use at least 12 characters'),
		v.maxLength(128, 'Use at most 128 characters')
	)
});
