import type { PageLoad } from './$types';

export const ssr = false;
export const load: PageLoad = ({ params, url }) => ({ rundeId: Number(params.id), feld: Number(url.searchParams.get('feld') ?? 1) || 1 });
