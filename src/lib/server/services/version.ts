/**
 * Which content to read, by the name of its column: what visitors see, or what editors saved last.
 * Everything has a draft, so with `draft` nothing is missing for not being live.
 */
export type ContentVersion = 'draft' | 'published';
