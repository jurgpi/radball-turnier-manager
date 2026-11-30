import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	benutzer: locals.benutzer ? { name: locals.benutzer.name, rolle: locals.benutzer.rolle } : null
});
