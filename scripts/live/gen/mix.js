import { c01 } from "./seed.js";
export const ROLES = {
  acid: { role: "lead", db: -7, floor: 0 },
  screech: { role: "lead", db: -25, floor: 0, audible: -26, gain_max: 0.08 },
  midbass: { role: "low-mid", db: -9, floor: 1 },
  midbass_ans: { role: "low-mid", db: -10, floor: 1 },
  bed: { role: "pad", db: -13, floor: 2, lpf: 6500 },
  sweep: { role: "pad", db: -14, floor: 2, lpf: 7500 },
  wall: { role: "air", db: -20, floor: 3, lpf: 9000 },
};
const FLOORS = { bass: 140, lowmid: 260, pad: 420 };
export const RIDE = true;
const ENERGY_DB = { lead: 2, pad: -4, air: -4, "low-mid": 0 }, CROWD_DB = 0.8;
const AUDIBLE_DB = { lead: -11, "low-mid": -13, pad: -17, air: -21 }, SHARE_DB = 1.5;
const AIR_LPF = 5000;
const BAND = { lead: "mid", "low-mid": "low", pad: "mid", air: "top" };
const sounds = (p) => !!p && p.playing !== false && /[a-g]/.test(String(p.pattern ?? ""));
export function roleMix(parts, { energy = 0.55, bass = true } = {}) {
  const on = (parts ?? []).filter((p) => ROLES[p.id] && sounds(p)), crowd = Math.max(0, on.length - 2) * CROWD_DB, e = c01(energy) - 0.5;
  const has = (role) => on.some((p) => ROLES[p.id].role === role);
  const lpfOf = (p) => +(p.patch?.post_lpf || p.post_lpf || ROLES[p.id].lpf || 18000), roleOf = (p) => ROLES[p.id].role === "air" && lpfOf(p) < AIR_LPF ? "pad" : ROLES[p.id].role;
  const mates = (p) => on.filter((q) => BAND[roleOf(q)] === BAND[roleOf(p)]).length - 1;
  for (const p of parts ?? []) {
    const R = ROLES[p.id]; if (!R) continue;
    if (RIDE && p.role_db != null) { p.mix_db = +p.role_db; delete p.role_db; }
    else if (RIDE) { const want = R.db + (p.held_pad ? 4 : 0) + (ENERGY_DB[R.role] ?? 0) * e - (R.role === "lead" ? 0 : crowd), floor = (R.audible ?? AUDIBLE_DB[roleOf(p)]) + (roleOf(p) === R.role ? Math.max(0, mates(p)) * SHARE_DB : 0); p.mix_db = Math.round(Math.min(-1, Math.max(want, floor)) * 10) / 10; }
    if (R.gain_max && +p.gain > R.gain_max) p.gain = R.gain_max;
    let hp = 0;
    if (bass && R.floor >= 1) hp = FLOORS.bass;
    if (R.floor >= 2 && has("low-mid")) hp = FLOORS.lowmid;
    if (R.floor >= 3 && has("pad")) hp = FLOORS.pad;
    if (R.role === "lead" && has("low-mid")) hp = Math.max(hp, FLOORS.bass);
    if (hp) p.hpf = Math.round(Math.max(+p.hpf || 0, hp));
    if (R.lpf) p.post_lpf = Math.round(Math.min(+p.post_lpf || 18000, R.lpf * (1 + 0.3 * e)));
  }
  return parts;
}
