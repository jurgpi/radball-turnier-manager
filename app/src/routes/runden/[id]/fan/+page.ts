import type { PageLoad } from './$types';

export const ssr = false; // alles kommt live; ohne Netz zeigt die Seite den zuletzt gespeicherten Stand
export const load: PageLoad = ({ params }) => ({ rundeId: Number(params.id) });
