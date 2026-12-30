// „So wird gespielt“ für das Gruppen-Plakat: aus Gruppen und Finalmodus einer Kategorie ein verständlicher Text.
import { vorlage, type Modus, type VQuelle } from './ko.ts';

const WORT = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
export const zahlwort = (n: number) => WORT[n] ?? String(n);
const gross = (s: string) => s[0].toUpperCase() + s.slice(1);
export const aufzaehlen = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} und ${x[x.length - 1]}`);

export function spielmodusText(gruppen: { name: string; mannschaften: number; spiele: number }[], modus: Modus | null): string {
	if (!gruppen.length) return '';
	const groessen = gruppen.map((g) => g.mannschaften);
	const spiele = gruppen.reduce((s, g) => s + g.spiele, 0);
	const gleich = groessen.every((x) => x === groessen[0]);
	const n = gruppen.length;
	const namen = n > 2 ? `${gruppen[0].name} bis ${gruppen[n - 1].name}` : gruppen.map((g) => g.name).join(', ');
	const anfang =
		n === 1
			? `${gross(zahlwort(groessen[0]))} ${groessen[0] === 1 ? 'Mannschaft' : 'Mannschaften'}`
			: `${gross(zahlwort(n))} Gruppen (${namen}) mit ${gleich ? `je ${zahlwort(groessen[0])}` : aufzaehlen(groessen.map(zahlwort))} Mannschaften`;
	const text = `${anfang}, jeder gegen jeden: ${spiele} ${spiele === 1 ? 'Spiel' : 'Spiele'}.`;

	const v = modus && vorlage(modus, groessen);
	if (!v) return text;
	const q = (x: VQuelle) => ('g' in x ? `${x.rang}.\u00a0${gruppen[x.g].name}` : '');
	const paare = (art: string) => v.filter((s) => s.bezeichnung.startsWith(art)).map((s) => `${q(s.heim)} – ${q(s.gast)}`).join(', ');
	if (modus === 'viertelfinale') return `${text} Danach Viertelfinale (${paare('Viertelfinale')}), Halbfinale, Spiel um Platz 3 und Finale. Die Verlierer der Viertelfinali scheiden aus.`;
	if (modus === 'halbfinale') return `${text} Danach Halbfinale (${paare('Halbfinale')}), Spiel um Platz 3 der Verlierer und Finale der Sieger.`;
	if (n === 1) return `${text} Danach ${aufzaehlen(v.map((s) => `${s.bezeichnung} (${q(s.heim)} – ${q(s.gast)})`))}.`;
	return `${text} Danach spielen die Gleichplatzierten gegeneinander: ${aufzaehlen(v.map((s) => `${s.bezeichnung} (${q(s.heim)} – ${q(s.gast)})`))}.`;
}
