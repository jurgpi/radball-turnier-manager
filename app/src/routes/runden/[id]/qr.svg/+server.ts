// QR-Code zur Fan-App dieser Runde – für Infoscreen, Anzeigetafel und Aushänge.
import QRCode from 'qrcode';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, url }) => {
	const svg = await QRCode.toString(`${url.origin}/runden/${Number(params.id)}/fan`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
	return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' } });
};
