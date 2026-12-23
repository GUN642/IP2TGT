// Sichtbarkeit der LZ aus dem Cockpit: Sichtlinie vom Auge des Piloten zur LZ-Mitte über das
// Höhenprofil des Flugwegs (Gelände, Wald, Gebäude). Ab dem IP führt der Flugweg gerade auf die
// LZ zu, daher liegt die Sichtlinie in der Ebene des Profils. Leitungen und Masten verdecken nicht.

const EYE = 2; // m Augenhöhe über dem Bezugspunkt des Luftfahrzeugs
const TARGET = 1; // m über dem Boden der LZ-Mitte
const R_EFF = 6371000 * 1.17; // Erdkrümmung mit Refraktion
const DT = 0.5;

/**
 * o: { prof: {s, g, k}, traj, gTGT, D (Strecke bis LZ), clearR (LZ-Radius, gilt als frei), extra (m höher) }
 * Ergebnis: { segs: [{s0, s1, vis}], from: {dist, t} | null (durchgehend sichtbar ab),
 *             glimpse: {dist, t} | null (erstmals kurz sichtbar), by (Verdeckung davor), always }
 */
export function lzVisibility(o) {
  const { prof: P, traj, gTGT, D } = o;
  const clearR = Math.max(15, o.clearR || 0);
  const extra = o.extra || 0;
  const zT = gTGT + TARGET;
  const pts = [];
  for (let i = 0; i < P.s.length && P.s[i] < D; i++) {
    let top = P.g[i],
      kind = "Gelände";
    if (D - P.s[i] > clearR)
      for (const [k, l] of [["bld", "Gebäude"], ["tree", "Wald/Bäume"]]) {
        const v = P.k[k]?.[i];
        if (v != null && isFinite(v) && v > top) {
          top = v;
          kind = l;
        }
      }
    pts.push([P.s[i], top, kind]);
  }
  const t0 = traj.times.ip,
    t1 = traj.times.hover;
  const smp = [];
  for (let t = t0; t <= t1 + 1e-6; t += DT) {
    const st = traj.sample(t, gTGT);
    const zE = st.alt + EYE + extra;
    const L = D - st.s;
    let by = null,
      worst = 0;
    if (L > 5)
      for (const [s, top, kind] of pts) {
        const a = s - st.s;
        if (a <= 5) continue;
        const line = zE + ((zT - zE) * a) / L - (a * (L - a)) / (2 * R_EFF);
        if (top - line > worst) {
          worst = top - line;
          by = kind;
        }
      }
    smp.push({ s: st.s, t, dist: Math.max(0, L), vis: !by, by });
  }
  if (!smp.length) return { segs: [], from: null, glimpse: null, by: null, always: false };
  // sehr kurze Verdeckungen (bis 1 s, einzelner Baum) nicht als Unterbrechung werten
  for (let i = 0; i < smp.length; ) {
    let j = i;
    while (j < smp.length && smp[j].vis === smp[i].vis) j++;
    if (!smp[i].vis && j - i <= 2 && i > 0 && j < smp.length) for (let q = i; q < j; q++) smp[q].vis = true;
    i = j;
  }
  const segs = [];
  for (const p of smp) {
    const l = segs[segs.length - 1];
    if (l && l.vis === p.vis) l.s1 = p.s;
    else {
      if (l) l.s1 = p.s;
      segs.push({ s0: p.s, s1: p.s, vis: p.vis });
    }
  }
  let i = smp.length;
  while (i > 0 && smp[i - 1].vis) i--;
  const mk = (p) => (p ? { s: p.s, dist: p.dist, t: t1 - p.t, tAbs: p.t } : null);
  const g = smp.findIndex((p) => p.vis);
  return {
    segs,
    from: mk(smp[i]),
    glimpse: g >= 0 && g < i ? mk(smp[g]) : null,
    by: i > 0 ? smp[i - 1].by : null,
    always: i === 0,
    at: (t) => smp[Math.min(smp.length - 1, Math.max(0, Math.round((t - t0) / DT)))].vis,
  };
}
