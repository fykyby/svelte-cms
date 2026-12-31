/** Remembers which browser started to connect Google, so that nobody can be sent back with the login of someone else. */
export const LOGIN_COOKIE = 'cms_google_login';
export const LOGIN_COOKIE_PATH = '/_/google';
/** In seconds. */
export const LOGIN_COOKIE_AGE = 60 * 60;
