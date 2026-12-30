// Bezeichnung eines Turniertags: beim Cup „3. Runde · Sulz“, beim Grümpelturnier nur der Ort.
export const rundenTitel = (r: { nr: number; ort: string; art?: string }, trenner = ' · ') => (r.art === 'gruempel' ? r.ort : `${r.nr}. Runde${trenner}${r.ort}`);
