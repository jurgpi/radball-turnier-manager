// Spielplan einer Gruppe: Jeder gegen Jeden nach der Kreismethode.
// Bei nur zwei Mannschaften spielen sie dreimal gegeneinander (wie im bisherigen Excel).

export type Paarung = { heim: number; gast: number };

export function jederGegenJeden(mannschaften: number[]): Paarung[] {
	const t: (number | null)[] = [...mannschaften];
	if (t.length < 2) return [];
	if (t.length === 2) {
		const [a, b] = t as number[];
		return [
			{ heim: a, gast: b },
			{ heim: b, gast: a },
			{ heim: a, gast: b }
		];
	}
	if (t.length % 2) t.push(null);
	const n = t.length;
	let reihe = [...t];
	const paare: Paarung[] = [];
	for (let r = 0; r < n - 1; r++) {
		for (let i = 0; i < n / 2; i++) {
			const x = reihe[i];
			const y = reihe[n - 1 - i];
			if (x !== null && y !== null) paare.push(r % 2 ? { heim: y, gast: x } : { heim: x, gast: y });
		}
		reihe = [reihe[0], reihe[n - 1], ...reihe.slice(1, n - 1)];
	}
	return paare;
}
