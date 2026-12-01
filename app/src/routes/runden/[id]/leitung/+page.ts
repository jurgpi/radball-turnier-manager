import type { PageLoad } from './$types';

export const ssr = false; // Live-Ansicht, alles kommt über den Live-Strom
export const load: PageLoad = ({ params }) => ({ rundeId: Number(params.id) });
