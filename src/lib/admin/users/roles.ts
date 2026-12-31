import type { UserRole } from '../../core/users.js';

export const roles: Record<UserRole, { label: string; description: string }> = {
	editor: {
		label: 'Editor',
		description: 'Can create, change, publish and delete all content.'
	},
	admin: {
		label: 'Admin',
		description: 'Can also manage users, the site settings and the SEO settings.'
	}
};
