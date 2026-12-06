export const GATE_DB = -40;
const db = (v) => Math.round(200 * Math.log10(Math.max(1e-6, v ?? 0))) / 10;
export function hatGap(L, kickRef) {
  if (!L) return null;
  const kick = db(L.kick) > GATE_DB ? db(L.kick) : kickRef ?? db(L.kick), hat = db(Math.sqrt((L.hat ?? 0) ** 2 + (L.ohat ?? 0) ** 2));
  return { kick, hat, gap: kick > GATE_DB && hat > GATE_DB ? Math.round((hat - kick) * 10) / 10 : null };
}
