import type { PageLoad } from './$types';

export const ssr = false; // reine Live-Ansicht für Bildschirm/Beamer
export const load: PageLoad = ({ params }) => ({ rundeId: Number(params.id) });
