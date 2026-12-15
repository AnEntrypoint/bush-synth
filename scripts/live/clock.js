const slim = (p, start) => ({ idx: p.idx, name: p.name, bars: p.bars, bar0: p.bar0, energy: Math.round(p.energy * 100) / 100, bpm: p.bpm, mood: p.mood ?? null, toward: p.toward_mood ?? null, start: Math.round(start * 1000) / 1000 });
const endOf = (x) => x.start + x.bars * 240 / x.bpm;

export function createClock({ plan, resolve }) {
  let G = null;
  const guideOf = (file, live, from) => {
    const g = resolve(file, live);
    if (g.toward) g.morph = { ...(g.morph ?? {}), from_bar: from };
    return g;
  };
  return {
    tick(el, file, live = null) {
      const rev = JSON.stringify([file, live]);
      let dirty = false;
      if (!G) {
        const g = guideOf(file, live, 0), cur = slim(plan(g, 0, 0), el + 1);
        G = { n: 1, rev, towardKey: JSON.stringify(g.toward ?? null), morphFrom: 0, guide: g, cur, next: slim(plan(g, 1, cur.bars), endOf(cur)) };
        dirty = true;
      }
      if (G.rev !== rev) {
        const tk = JSON.stringify(resolve(file, live).toward ?? null);
        const bar = G.cur.bar0 + Math.max(0, Math.floor((el - G.cur.start) * G.cur.bpm / 240));
        const from = tk !== G.towardKey ? bar : G.morphFrom;
        const g = guideOf(file, live, from);
        G = { ...G, n: G.n + 1, rev, towardKey: tk, morphFrom: from, guide: g, next: slim(plan(g, G.cur.idx + 1, G.cur.bar0 + G.cur.bars), endOf(G.cur)) };
        dirty = true;
      }
      for (let step = 0; step < 4 && el >= G.next.start; step++) {
        const cur = G.next;
        G = { ...G, cur, next: slim(plan(G.guide, cur.idx + 1, cur.bar0 + cur.bars), endOf(cur)) };
        dirty = true;
      }
      return { G, changed: dirty };
    },
  };
}
