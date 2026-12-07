import { c01 } from "./seed.js";
export const ROLES = {
  acid: { role: "lead", db: -7, floor: 0 },
  screech: { role: "lead", db: -10, floor: 0 },
  midbass: { role: "low-mid", db: -9, floor: 1 },
  midbass_ans: { role: "low-mid", db: -10, floor: 1 },
  bed: { role: "pad", db: -13, floor: 2, lpf: 6500 },
  sweep: { role: "pad", db: -14, floor: 2, lpf: 7500 },
  wall: { role: "air", db: -20, floor: 3, lpf: 9000 },
};
const FLOORS = { bass: 140, lowmid: 260, pad: 420 };
export const RIDE = true;
const ENERGY_DB = { lead: 2, pad: -4, air: -4, "low-mid": 0 }, CROWD_DB = 0.8;
const sounds = (p) => !!p && p.playing !== false && /[a-g]/.test(String(p.pattern ?? ""));
export function roleMix(parts, { energy = 0.55, bass = true } = {}) {
  const on = (parts ?? []).filter((p) => ROLES[p.id] && sounds(p)), crowd = Math.max(0, on.length - 2) * CROWD_DB, e = c01(energy) - 0.5;
  const has = (role) => on.some((p) => ROLES[p.id].role === role);
  for (const p of parts ?? []) {
    const R = ROLES[p.id]; if (!R) continue;
    if (RIDE) p.mix_db = Math.round((R.db + (p.held_pad ? 4 : 0) + (ENERGY_DB[R.role] ?? 0) * e - (R.role === "lead" ? 0 : crowd)) * 10) / 10;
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
