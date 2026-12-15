import { NAMES, clamp, r4, tok } from './seed.js';

const mod = (n, d) => (n % d + d) % d;
const spell = n => NAMES[n % 12] + (Math.floor(n / 12) - 1);
const colors = {
  reed: [51, 73, 61], acid: [57, 86, 71], screech: [62, 88, 75],
  zapfx: [59, 89, 76], bubble: [60, 87, 72], dew: [56, 78, 65]
};

function recall(notes, hook, pitch, L, pulse, x, mask, mid, ceiling, reed, crown) {
  if (notes.length < (reed ? 6 : 4)) return;
  const opening = x.name === 'lock', bridge = x.name === 'break';
  const size = opening || bridge ? 3 : 4;
  const arc = opening ? .1 : x.name === 'peak' ? .58 : .16;
  const aim = arc + ((pulse.seed >>> 10) % 11) * .014;
  let start = -1, best = Infinity;
  for (let j = 0; j <= (reed ? 0 : notes.length-size); j++) {
    const a = notes[j];
    const span = notes[j+size-1].at - a.at;
    let cost = 9*Math.abs(aim-a.at/(x.bars*16)) + .55*Math.max(0,span-24);
    if (j && a.at - notes[j-1].at - notes[j-1].len < 3) cost += 2;
    if (a.tail.includes('?')) cost += 1;
    if (j && notes[j-1].tail.includes('~')) continue;
    for (let k=0; k<size; k++) {
      const note = notes[j+k];
      if (note === crown || note.tail.includes('~')) { cost = Infinity; break; }
      if (!(mask[note.at>>4] & (1<<mod(hook[k],L)))) cost += !k ? 6 : Math.min(3,note.len);
    }
    if (cost < best) { best = cost; start = j; }
  }
  if (start < 0) return;
  let anchor = 0;
  if (bridge || !(mask[notes[start].at>>4] & 1)) {
    for (let d = 1; d <= L; d++) if (mask[notes[start].at>>4] & (1<<mod(d,L))) { anchor = d; break; }
  }
  const center = reed ? clamp(notes[0].key,52,63) : mid;
  anchor += L*Math.round((center-pitch(anchor))/12);
  let lo = 128, hi = 0;
  for (let k=0; k<size; k++) {
    const n = pitch(anchor + (bridge ? -hook[k] : hook[k]));
    lo = Math.min(n,lo);
    hi = Math.max(n,hi);
  }
  if (hi > ceiling) anchor -= L;
  else if (lo < (reed ? 48 : 56) && hi + 12 <= ceiling) anchor += L;
  for (let k=0; k<size; k++) notes[start+k].quote = pitch(anchor + (bridge ? -hook[k] : hook[k]));
  if (reed && x.name === 'outro') {
    const last = notes.length-1;
    for (let j=last-1; j<=last; j++) {
      const n = notes[j].key, oct = n + 12*Math.round((pitch(anchor)-n)/12);
      notes[j].quote = oct >= 47 && oct <= ceiling ? oct : n;
    }
  }
}

function inflect(p, pulse, x, isReply) {
  const { wood, space, tension, lift } = pulse;
  const beat = 60 / x.bpm, open = x.name === 'break' || x.name === 'outro';
  const air = open ? .7 + space * .3 : space * .64;
  const q = p.patch = { ...p.patch }, sw = p.sweeps = { ...p.sweeps };
  const move = (key, a, z) => {
    if (!(q[key] > 0) || sw[key]) return;
    const start = r4(q[key] * a), end = r4(q[key] * z);
    sw[key] = isReply !== open ? [end, start] : [start, end];
  };
  if (q.a != null && q.a < .009) q.a = r4(q.a + beat * (.002 + .006 * air) * (1 - .75 * wood));
  if (q.r > 0 && !sw.r && q.r < beat * .55) q.r = r4(q.r + beat * air * (isReply ? .03 : .063));
  if (p.id === 'acid' || p.id === 'reed') {
    move('osc2_mix', .88 + wood * .09, 1.03 + lift * .14);
    move('fd', .93 - .12 * wood, 1.08 + air * .17);
    if (q.formant > 0) move('vowel_env', .76 + .15 * tension, 1.04 + .1 * air);
  } else {
    move('d', .97 - .08 * wood, 1.05 + .17 * air);
    move('osc2_mix', .9, 1.04 + .07 * tension);
  }
  if (q.osc1_wave === 6) {
    move('osc1_index', .86 + wood * .06, .94 + tension * .08);
    move('fm_decay', .86 + (1 - wood) * .08, 1 + .12 * air);
  }
}

function attacks(t) {
  const notes = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '.' || t[i] === '-') continue;
    const m = /^([a-g]b?)(-?\d+)([!?~]*)$/.exec(t[i]);
    if (!m) return [];
    const at = i;
    while (t[i+1] === '-') ++i;
    notes.push({ at, len:i-at+1, key:12*(Number(m[2])+1)+NAMES.indexOf(m[1]), tail:m[3] });
  }
  return notes;
}

function syncopate(notes, steps, pulse, isReply, crown, sounded) {
  const { pocket, motif, space } = pulse;
  for (let j = 0; j < notes.length; j++) {
    const a = notes[j], left = notes[j-1], right = notes[j+1];
    const beat = a.at >> 2, offset = a.at % 4;
    if (a === crown || a.len > 3 || a.at >= steps - 4 || a.tail.includes('~') || left?.tail.includes('~')) continue;
    if (isReply && (!offset || (a.at & 15) >= 13)) continue;
    const behind = left ? a.at - left.at - left.len : a.at;
    const ahead = (right?.at ?? steps) - a.at - a.len;
    if (!behind || !ahead) continue;
    const target = isReply ? 4 - motif[(beat+2)&3] : motif[beat&3];
    const reach = pocket > .63 || isReply ? 2 : 1;
    let best = Infinity, shift = 0;
    for (let d = Math.max(1-behind, -offset, -reach); d <= Math.min(ahead-1, 3-offset, reach); d++) {
      const at = a.at + d;
      if (((at + a.len - 1) >> 4) !== ((a.at + a.len - 1) >> 4)) continue;
      let cost = Math.abs(offset+d-target) + Math.abs(d) * (.7 - .46*pocket);
      if (sounded[at]) cost += 4;
      if (sounded[at-1] || sounded[at+1]) cost += space;
      if (ahead >= 6 && d > 0) cost += space * 1.7;
      if (cost < best) { best = cost; shift = d; }
    }
    a.at += shift;
  }
}

export function dialogue(A) {
  const { pulse, x, g, out } = A;
  if (!pulse || !out?.parts?.length || !g?.scale?.length || !(g.root_hz > 0)) return;
  const { seed, motif, cycle, tension, lift, space } = pulse;
  const arc = (g.arc ?? []).map(s => s.name ?? s), peak = arc.lastIndexOf('peak');
  const shift = (g.track_info?.transpose ?? 0) + (peak >= 0 && mod(x.idx, arc.length) >= peak ? 2 : 0);
  const home = Math.round(69+12*Math.log2(g.root_hz/440)) + shift;
  const scale = g.scale, L = scale.length;
  const pitch = d => home + 12*Math.floor(d/L) + scale[mod(d,L)];
  const chords = out.chords, bars = x.bars;
  const pool = [];
  for (let d = Math.floor((46-home)/12)*L; pitch(d) <= 103; d++) {
    const n = pitch(d);
    if (n >= 46) pool.push({ d, n, bit:1<<mod(d,L) });
  }
  const mask = new Int32Array(bars);
  for (let bar = 0; bar < bars; bar++) {
    const degrees = chords?.[bar]?.tones ?? [0,2,4];
    for (const d of degrees) mask[bar] |= 1<<mod(d,L);
  }
  const dir = seed & 1 ? 1 : -1;
  const leap = dir * (1 + (motif[0] + (seed >>> 4)) % 3);
  const curl = leap - dir * (1 + ((motif[1] + (seed>>>7)) % 3));
  const twist = dir * (motif[3] - 2);
  const tail = twist !== curl ? twist : curl + (curl > 0 ? -1 : 1) * (motif[2] === 3 ? 2 : 1);
  const hook = [0, leap, curl, tail];
  const turn = [0, -dir, tail-leap, curl-leap];
  const reverse = [0, tail-curl, leap-curl, -curl];
  const forms = [hook, [0, leap, leap+dir, tail], turn, reverse];
  const broken = x.name === 'break', high = x.name === 'peak', ending = x.name === 'outro';
  const sung = new Int16Array(bars * 16), lines = [];
  for (const id of ['reed','acid','screech','zapfx','dew','bubble']) {
    const p = out.parts.find(part => part.id === id);
    if (!p?.pattern) continue;
    const t = tok(p.pattern), notes = attacks(t);
    if (!notes.length) continue;
    const lead = id === 'acid', reed = id === 'reed', reply = !lead && !reed;
    const grid = p.grid || 4, width = grid*4;
    const [floor, max, mid] = colors[id];
    const crown = high && lead ? notes.reduce((a,b) => b.key > a.key ? b : a) : null;
    const ceiling = crown ? Math.max(floor+13, Math.min(max, crown.key-1)) : max;
    const hp = p.patch?.hpf || 0;
    const low = Math.max(floor, Math.min(ceiling-13, Math.round(69+12*Math.log2(Math.max(1,hp)/570))));
    const register = mid + (lead ? high ? 3 + 2*lift : broken ? -3 : x.name === 'lock' ? -2 : 0 : 0);
    const band = pool.filter(k => k.n >= low && k.n <= ceiling);
    if (grid === 4 && (lead || id === 'zapfx')) syncopate(notes,t.length,pulse,reply,crown,sung);
    if (!reply && grid === 4) recall(notes,hook,pitch,L,pulse,x,mask,register,ceiling,reed,crown);
    let cursor = 0, cell = 0, anchor = 0, phrase = -1, prev = null, figure = hook, call = null;
    for (let j = 0; j < notes.length; j++) {
      const a = notes[j], next = notes[j+1];
      const bar = Math.floor(a.at / width), step = Math.floor(a.at*4/grid), section = Math.floor(bar/cycle);
      const silence = prev ? a.at - prev.at - prev.len : Infinity;
      const changed = prev && mask[bar] !== mask[Math.floor(prev.at/width)];
      const entrance = !prev || changed || section !== phrase || silence >= 3*grid || prev.quote != null && a.quote == null;
      if (entrance) cell = 0;
      const k = cell & 3;
      const landing = !next || next.at-a.at-a.len >= 2*grid;
      const until = (bar+1)*width - a.at;
      const crossing = mask[bar+1] && mask[bar+1] !== mask[bar] && until <= Math.max(grid/2,a.len);
      const common = crossing ? mask[bar] & mask[bar+1] : 0;
      const chord = common || mask[bar];
      if (reply) {
        while (cursor < lines.length && lines[cursor].step < step) call = lines[cursor++];
        if (call && step - call.step > cycle*16) call = null;
      }
      if (!k) {
        const variation = (section + (cell>>2) + (seed>>>8)) & 3;
        figure = reply ? (call && call.up ? turn : reverse) :
          !j || reed ? hook : broken ? turn : ending ? reverse : x.name === 'lock' ? hook :
          high && (cell & 4) ? forms[1] : section%3 === 0 && !cell ? hook : forms[variation];
      }
      const blend = lead && high ? 1 - Math.abs(j/notes.length - .68) * 2 : 0;
      let target = register + blend*3 + clamp(a.key-register,-9,9) * (reply ? .42 : .28);
      if (k) target = .15*target + .85*pitch(anchor + figure[k]);
      if (reply && call && !k) {
        const echo = call.n + 12*Math.round((target-call.n)/12);
        target += .58 * (echo-target);
      }
      if (grid === 6 && prev && !entrance) target = pitch(prev.d - 1);
      const again = j >= 3 && notes[j-2].key === a.key && notes[j-3].key === prev.key && a.key !== prev.key;
      if (again && !changed && !entrance && grid === 4 && notes[j-2].quote == null) target = notes[j-2].n;
      const strong = entrance || landing || crossing || (!k && grid !== 6) || a.len > grid/2 || a.tail.includes('!') || id === 'zapfx' || id === 'dew';
      const fixed = reed && !ending && j === notes.length-1 || a === crown || a.tail.includes('~') || prev?.tail.includes('~');
      const quote = fixed ? a.key : a.quote;
      let best = Infinity, chosen = null;
      for (const key of quote != null ? pool : band) {
        const n = key.n;
        let cost = Math.abs(n-target);
        if (!(chord & key.bit)) cost += strong ? 24 : 1.45 - tension;
        if (prev && silence < 3*grid) {
          const delta = Math.abs(n-prev.n);
          cost += .22*delta + Math.max(0,delta-6) * 1.45;
          if (delta === 0 && a.key !== prev.key) cost += 2.5;
          if (delta === 0 && j >= 2 && notes[j-2].n === n) cost += 3.7;
        }
        if (reply && sung[step]) {
          const distance = Math.abs(n-sung[step]) % 12;
          if (!distance || distance === 1 || distance === 11) cost += 3 + space*3;
        }
        if (quote != null) cost = Math.abs(n-quote);
        if (cost < best) { best = cost; chosen = key; }
      }
      if (!chosen) return;
      if (!k) anchor = chosen.d;
      a.n = chosen.n;
      a.d = chosen.d;
      if (!reply) lines.push({ step, n:a.n, up:prev && a.n > prev.n });
      for (let u=step; u<Math.ceil((a.at+a.len)*4/grid); u++) sung[u] = a.n;
      prev = a;
      phrase = section;
      cell++;
    }
    if (!reply && lines.length > notes.length) lines.sort((a,b) => a.step-b.step);
    t.fill('.');
    for (const a of notes) {
      t[a.at] = spell(a.n) + a.tail;
      t.fill('-', a.at+1, a.at+a.len);
    }
    p.pattern = t.join(' ');
    inflect(p,pulse,x,reply);
  }
}
