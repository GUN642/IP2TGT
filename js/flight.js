// Anflugprofil IP -> TGT: Geländefolgeflug, Verzögerung, Hover, Landung.
// Erzeugt eine vorab berechnete Trajektorie (zeitlich abgetastet), damit
// Pause/Spulen jederzeit deterministisch funktioniert.

import { direct } from "./geo.js?v=39";

export const PHASES = {
  LEADIN: "ANFLUG IP",
  INBOUND: "INBOUND",
  DECEL: "VERZÖGERUNG",
  HOVER: "HOVER",
  DESCENT: "AUFSETZEN",
  LANDED: "SAFE DOWN",
  LIFTOFF: "ABHEBEN",
  DEPART: "ABFLUG",
  OUTBOUND: "ABFLUG",
};

const DT = 0.05;
const G0 = 9.80665;
const DEG = Math.PI / 180;

const smoothstep = (x) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

/** Punkte entlang der Bahn (Abstand ds) als {s, lat, lon}. */
export function pathPoints(start, courseStart, length, ds) {
  const n = Math.max(2, Math.ceil(length / ds) + 1);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const s = Math.min(i * ds, length);
    const p = direct(start.lat, start.lon, courseStart, s);
    pts.push({ s, lat: p.lat, lon: p.lon });
  }
  return pts;
}

function movingAvg(arr, half) {
  const out = new Float64Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let sum = 0,
      n = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(arr.length - 1, i + half); j++) {
      sum += arr[j];
      n++;
    }
    out[i] = sum / n;
  }
  return out;
}

/**
 * Geglättete Bodenreferenz für Geländefolgeflug.
 * ground: Rohhöhen (Gelände + Hindernisse) im Abstand ds.
 */
export function smoothGroundProfile(ground, ds, gsMs) {
  const k = (m) => Math.max(1, Math.round(m / ds));
  // Enges Geländefolgen (Konturenflug): die Sollhöhe über Grund wird gehalten.
  // Begrenzt werden nur die Steig-/Sinkraten (~2000 ft/min steigen, ~1400 ft/min sinken),
  // damit Kuppen und Hindernisse rechtzeitig, aber nicht unnötig hoch überflogen werden.
  const v = Math.max(gsMs, 10);
  const maxClimb = Math.min(0.35, 10 / v) * ds;
  const maxDesc = Math.min(0.3, 7 / v) * ds;
  let G = movingAvg(ground, k(25));
  for (let i = 0; i < G.length; i++) G[i] = Math.max(G[i], ground[i]);
  for (let i = 1; i < G.length; i++) G[i] = Math.max(G[i], G[i - 1] - maxDesc);
  for (let i = G.length - 2; i >= 0; i--) G[i] = Math.max(G[i], G[i + 1] - maxClimb);
  G = movingAvg(G, k(15));
  for (let i = 0; i < G.length; i++) G[i] = Math.max(G[i], ground[i] - 1);
  return G;
}

function filtfilt(arr, tau, dt) {
  const a = dt / (tau + dt);
  const out = Float64Array.from(arr);
  for (let i = 1; i < out.length; i++) out[i] = out[i - 1] + a * (out[i] - out[i - 1]);
  for (let i = out.length - 2; i >= 0; i--) out[i] = out[i + 1] + a * (out[i] - out[i + 1]);
  return out;
}

// ---------------------------------------------------------------------------
// Flugweg: Polygonzug (z. B. Start -> IP -> LZ) mit ausgerundeter Kurve an den Zwischenpunkten
// ---------------------------------------------------------------------------

const R_EARTH = 6371008.8;
const angDiff = (a, b) => ((b - a + 540) % 360) - 180;

/**
 * wps: Wegpunkte [{lat, lon}], ds: Abstand der Profilpunkte (m), turnR: Kurvenradius (m).
 * Liefert { pts: [{s, lat, lon}], length, at(s) -> {lat, lon, crs} } (crs = rechtweisender Kurs).
 */
export function makePath(wps, ds, turnR = 0) {
  const lat0 = wps.reduce((a, p) => a + p.lat, 0) / wps.length;
  const lon0 = wps.reduce((a, p) => a + p.lon, 0) / wps.length;
  const ky = R_EARTH * DEG;
  const kx = Math.cos(lat0 * DEG) * ky;
  const toXY = (p) => [(p.lon - lon0) * kx, (p.lat - lat0) * ky];
  const fromXY = (x, y) => ({ lat: lat0 + y / ky, lon: lon0 + x / kx });
  const xy = wps.map(toXY);
  const verts = [xy[0]];
  for (let i = 1; i < xy.length - 1; i++) {
    const a = xy[i - 1],
      b = xy[i],
      c = xy[i + 1];
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]),
      l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (l1 < 1 || l2 < 1) continue;
    const d1 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1],
      d2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const ang = Math.acos(Math.min(1, Math.max(-1, d1[0] * d2[0] + d1[1] * d2[1])));
    if (ang < 0.5 * DEG || turnR <= 0) {
      verts.push(b);
      continue;
    }
    const tl = Math.min(turnR * Math.tan(ang / 2), 0.45 * l1, 0.45 * l2);
    const T1 = [b[0] - d1[0] * tl, b[1] - d1[1] * tl],
      T2 = [b[0] + d2[0] * tl, b[1] + d2[1] * tl];
    const n = 24;
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        u = 1 - t;
      verts.push([u * u * T1[0] + 2 * u * t * b[0] + t * t * T2[0], u * u * T1[1] + 2 * u * t * b[1] + t * t * T2[1]]);
    }
  }
  verts.push(xy[xy.length - 1]);
  const cum = new Float64Array(verts.length);
  for (let i = 1; i < verts.length; i++)
    cum[i] = cum[i - 1] + Math.hypot(verts[i][0] - verts[i - 1][0], verts[i][1] - verts[i - 1][1]);
  const length = cum[cum.length - 1];
  const last = verts.length - 1;
  const segH = (i) => Math.atan2(verts[i + 1][0] - verts[i][0], verts[i + 1][1] - verts[i][1]) / DEG;
  const vh = new Float64Array(verts.length);
  for (let i = 0; i <= last; i++) {
    if (i === 0) vh[i] = segH(0);
    else if (i === last) vh[i] = segH(last - 1);
    else {
      const h1 = segH(i - 1),
        h2 = segH(i);
      vh[i] = h1 + angDiff(h1, h2) / 2;
    }
  }
  const at = (s) => {
    let lo = 0,
      hi = last;
    if (s <= 0) hi = 1;
    else if (s >= length) lo = last - 1;
    else
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= s) lo = mid;
        else hi = mid;
      }
    let a = verts[lo],
      b = verts[hi],
      seg = cum[hi] - cum[lo];
    while (seg < 1e-6 && hi < last) {
      b = verts[++hi];
      seg = cum[hi] - cum[lo];
    }
    const f = seg > 0 ? (s - cum[lo]) / seg : 0;
    const p = fromXY(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
    // Kurs an den Stützpunkten gemittelt und linear interpoliert -> ruckfreie Kurve
    const fc = Math.min(Math.max(f, 0), 1);
    p.crs = (vh[lo] + angDiff(vh[lo], vh[hi]) * fc + 360) % 360;
    return p;
  };
  const n = Math.max(2, Math.ceil(length / ds) + 1);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const s = Math.min(i * ds, length);
    const p = at(s);
    pts.push({ s, lat: p.lat, lon: p.lon });
  }
  return { pts, length, at, ds };
}

/** Kurvenradius bei Standard-Querneigung (25°) */
// Hindernisfreiheit im End-/Abflug: Abstand (m, ca. 10 ft), freier Radius um die LZ (m), Sink-/Steiggradient
const OBST_CLEAR = 3.05; // ca. 10 ft über Hindernisoberkante
const OBST_FREE = 15;
const OBST_SINK = 0.8;
const OBST_CLIMB = 0.3;

export const turnRadius = (v) => (v * v) / (G0 * Math.tan(25 * DEG));

/**
 * @param {object} p
 *  path (makePath: Start -> IP -> LZ), sIP (m, Position des IP auf dem Weg), gs (m/s), agl (m), decelDist (m),
 *  hoverH (m), hoverTime (s), descentRate (m/s), profile {ds, G} (Bodenreferenz entlang path),
 *  groundTime (s, Zeit am Boden), dep (makePath ab LZ | null), depProfile {ds, G}, gTGT (m)
 */
export function buildTrajectory(p) {
  const v0 = p.gs;
  const path = p.path;
  const D = path.length;
  const dDec = Math.min(p.decelDist, D * 0.95);
  const sDec = D - dDec;
  const aDec = (v0 * v0) / (2 * dDec);
  const T1 = sDec / v0;
  const T2 = v0 / aDec;
  const T3 = p.hoverTime;
  const dep = p.dep || null;
  // Hindernisfreiheit im End- und Abflug: Mindesthöhe über Hindernissen (H = Gelände bzw.
  // Hindernisoberkante) mit begrenztem Sinken nach bzw. Steigen vor dem Hindernis.
  // Der Landeplatz selbst (Radius OBST_FREE) gilt als frei.
  const env = (prof, len, fromLz) => {
    if (!prof || !prof.H) return null;
    const H = prof.H, ds = prof.ds, m = H.length;
    const E = new Float64Array(m).fill(-Infinity);
    for (let i = 0; i < m; i++) {
      const dLz = fromLz ? i * ds : len - i * ds;
      // Hindernis gilt für die ganze Stützstelle (auch zwischen den Punkten): Nachbarn einbeziehen
      const h = Math.max(H[i], i > 0 ? H[i - 1] : -Infinity, i < m - 1 ? H[i + 1] : -Infinity);
      if (dLz > OBST_FREE && isFinite(h)) E[i] = h + OBST_CLEAR;
    }
    // in Flugrichtung: vor einem Hindernis nur mäßig steigen (up), danach steiler sinken (down)
    // (Anflug: Flugrichtung i steigend; Abflug: ebenfalls i steigend, weg von der LZ)
    const down = OBST_SINK * ds,
      up = OBST_CLIMB * ds;
    if (fromLz) {
      for (let i = m - 2; i >= 0; i--) E[i] = Math.max(E[i], E[i + 1] - up);
      for (let i = 1; i < m; i++) E[i] = Math.max(E[i], E[i - 1] - down);
    } else {
      for (let i = 1; i < m; i++) E[i] = Math.max(E[i], E[i - 1] - down);
      for (let i = m - 2; i >= 0; i--) E[i] = Math.max(E[i], E[i + 1] - up);
    }
    return { ds, E, at: (x) => {
      const f = Math.min(Math.max(x / ds, 0), m - 1);
      const k = Math.min(Math.floor(f), m - 2);
      const fr = f - k;
      const a = E[k], b = E[k + 1];
      if (!isFinite(a) || !isFinite(b)) return Math.max(a, b);
      return a * (1 - fr) + b * fr;
    } };
  };
  const envA = env(p.obstProfile, D, false);
  const envD = dep ? env(p.depObst, dep.length, true) : null;
  const gT = p.gTGT ?? 0;
  // Schwebehöhe ggf. über umliegende Hindernisse anheben (dann senkrechter Abstieg)
  const hExtra = envA ? Math.min(40, Math.max(0, envA.at(D) - (gT + p.hoverH))) : 0;
  const hHov = p.hoverH + hExtra;
  // nach dem Anflug: senkrecht landen (0) oder im Hover bleiben (p.hoverStay)
  const hStay = Math.max(0, p.hoverStay || 0);
  const T4 = Math.max(3, (Math.abs(hHov - hStay) / p.descentRate) * 1.4);
  const T5 = dep ? Math.max(3, p.groundTime || 0) : 8;
  // Abflug: senkrecht abheben, auf Abflugkurs drehen, beschleunigen und steigen, dann auf Kurs
  const hdgIn = path.at(D - 1).crs;
  const hdgOut = dep ? dep.at(1).crs : hdgIn;
  const dYaw = angDiff(hdgIn, hdgOut);
  // zügig: kurzes Abheben, Drehen auf Abflugkurs bereits im Steigen, Rest der Drehung beim Anfahren
  // Steighöhe über der LZ vor dem Anfahren (über Hindernisse am Abflugweg hinweg)
  const hLift = Math.max(p.hoverH + 4, hStay + 3, envD ? Math.min(60, envD.at(0) - gT) : 0);
  const Tlift = Math.max(2.5, hLift / 2.5); // ca. 500 ft/min senkrecht
  const Tturn = dep ? Math.abs(dYaw) / 30 : 0;
  const tTurn0 = 0.3 * Tlift; // Drehbeginn kurz nach dem Abheben
  const T6 = dep ? Math.max(Tlift, tTurn0 + 0.75 * Tturn) : 0;
  const aAcc = 3.0;
  const dAcc = dep ? Math.min((v0 * v0) / (2 * aAcc), dep.length * 0.8) : 0;
  const vAcc = Math.sqrt(2 * aAcc * dAcc);
  const T7 = dep ? vAcc / aAcc : 0;
  const T8 = dep ? Math.max(0, (dep.length - dAcc) / Math.max(vAcc, 1)) : 0;
  const tL = T1 + T2 + T3 + T4; // aufgesetzt
  const tUp = tL + T5; // Abheben
  const tDep = tUp + T6; // Beschleunigen
  const tOut = tDep + T7;
  const total = tOut + T8;
  const n = Math.ceil(total / DT) + 1;

  const t = new Float64Array(n),
    s = new Float64Array(n),
    sd = new Float64Array(n),
    v = new Float64Array(n);
  const acc = new Float64Array(n),
    agl = new Float64Array(n),
    w = new Float64Array(n),
    yaw = new Float64Array(n); // Drehung über der LZ (0..1)
  const phase = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const ti = i * DT;
    t[i] = ti;
    if (ti < T1) {
      s[i] = v0 * ti;
      v[i] = v0;
      agl[i] = p.agl;
      phase[i] = s[i] < p.sIP ? 0 : 1;
    } else if (ti < T1 + T2) {
      const tau = ti - T1;
      s[i] = sDec + v0 * tau - 0.5 * aDec * tau * tau;
      v[i] = v0 - aDec * tau;
      acc[i] = -aDec;
      const r = (D - s[i]) / dDec;
      agl[i] = hHov + (p.agl - hHov) * smoothstep(r);
      w[i] = smoothstep(1 - r);
      phase[i] = 2;
    } else if (ti < T1 + T2 + T3) {
      s[i] = D;
      agl[i] = hHov;
      w[i] = 1;
      phase[i] = 3;
    } else if (ti < tL) {
      const x = (ti - T1 - T2 - T3) / T4;
      s[i] = D;
      agl[i] = hStay + (hHov - hStay) * (0.5 + 0.5 * Math.cos(Math.PI * x));
      w[i] = 1;
      phase[i] = 4;
    } else if (ti < tUp || !dep) {
      s[i] = D;
      agl[i] = hStay;
      w[i] = 1;
      phase[i] = 5;
    } else if (ti < tDep) {
      const tau = ti - tUp;
      s[i] = D;
      agl[i] = hStay + (hLift - hStay) * smoothstep(tau / Tlift);
      yaw[i] = Tturn > 0 ? smoothstep((tau - tTurn0) / Tturn) : 1;
      w[i] = 1;
      phase[i] = 6;
    } else if (ti < tOut) {
      const tau = ti - tDep;
      s[i] = D;
      sd[i] = 0.5 * aAcc * tau * tau;
      v[i] = aAcc * tau;
      acc[i] = aAcc;
      const r = sd[i] / Math.max(dAcc, 1);
      agl[i] = hLift + (p.agl - hLift) * smoothstep(r);
      w[i] = 1 - smoothstep(r);
      yaw[i] = Tturn > 0 ? smoothstep((ti - tUp - tTurn0) / Tturn) : 1;
      phase[i] = 7;
    } else {
      s[i] = D;
      sd[i] = dAcc + vAcc * (ti - tOut);
      v[i] = vAcc;
      agl[i] = p.agl;
      yaw[i] = 1;
      phase[i] = 8;
    }
  }

  // Längslage: Trimmlage abhängig von Fahrt + Verzögerung (Flare) bzw. Beschleunigung
  const pitchRaw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const trim = 2 - 6 * Math.pow(v[i] / 41.2, 1.5);
    const flare = (-Math.atan(acc[i] / G0) * (acc[i] > 0 ? 0.9 : 1.6)) / DEG;
    pitchRaw[i] = phase[i] === 5 ? (hStay > 0 ? 1.5 : 0.5) : phase[i] === 4 || phase[i] === 6 ? 1.5 : trim + flare;
  }
  const pitch = filtfilt(pitchRaw, 1.0, DT);
  // Querlage in Kurven (koordiniert): tan(phi) = v^2 * Kruemmung / g
  const bankRaw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (v[i] < 3) continue;
    const pth = phase[i] >= 7 && dep ? dep : path;
    const x = phase[i] >= 7 && dep ? sd[i] : s[i];
    const k = angDiff(pth.at(x - 10).crs, pth.at(x + 10).crs) * DEG / 20;
    bankRaw[i] = Math.max(-30, Math.min(30, Math.atan((v[i] * v[i] * k) / G0) / DEG));
  }
  const bank = filtfilt(bankRaw, 0.8, DT);

  // Bodenreferenz entlang der Bahn (Anflug bzw. Abflug)
  const interp = (prof, x) => {
    const G = prof.G;
    const f = x / prof.ds;
    const k = Math.max(0, Math.min(Math.floor(f), G.length - 2));
    const fr = Math.min(Math.max(f - k, 0), 1);
    return G[k] * (1 - fr) + G[k + 1] * fr;
  };
  const Gs = new Float64Array(n);
  for (let i = 0; i < n; i++)
    Gs[i] = phase[i] >= 7 && p.depProfile ? interp(p.depProfile, sd[i]) : interp(p.profile, s[i]);
  // Verzögerung bzw. Anfahren: nie tiefer als die Hindernis-Mindesthöhe
  for (let i = 0; i < n; i++) {
    const e = phase[i] === 2 && envA ? envA.at(s[i]) : phase[i] === 7 && envD ? envD.at(sd[i]) : -Infinity;
    if (!isFinite(e)) continue;
    const alt = (1 - w[i]) * Gs[i] + w[i] * gT + agl[i];
    if (e > alt) agl[i] += e - alt;
  }

  const phaseNames = [
    PHASES.LEADIN,
    PHASES.INBOUND,
    PHASES.DECEL,
    PHASES.HOVER,
    hStay > 0 ? PHASES.HOVER : PHASES.DESCENT,
    hStay > 0 ? PHASES.HOVER : PHASES.LANDED,
    PHASES.LIFTOFF,
    PHASES.DEPART,
    PHASES.OUTBOUND,
  ];

  return {
    total,
    times: {
      ip: p.sIP / v0,
      decel: T1,
      hover: T1 + T2,
      descent: T1 + T2 + T3,
      landed: tL,
      liftoff: dep ? tUp : Infinity,
      depart: dep ? tDep : Infinity,
      end: total,
    },
    length: D,
    sIP: p.sIP,
    params: p,
    hdgOut,
    /** Zustand zur Zeit tt; gTGT = aktuelle Bodenhöhe am TGT (live nachgeführt) */
    sample(tt, gTGT) {
      const x = Math.min(Math.max(tt / DT, 0), n - 1);
      const i = Math.min(Math.floor(x), n - 2);
      const f = x - i;
      const L = (a) => a[i] * (1 - f) + a[i + 1] * f;
      const ph = phase[f < 0.5 ? i : i + 1];
      const si = L(s);
      const sdi = L(sd);
      let pos, track;
      if (ph >= 7 && dep) {
        pos = dep.at(sdi);
        track = pos.crs;
        if (ph === 7) track = pos.crs - dYaw * (1 - L(yaw)); // Restdrehung beim Anfahren
      } else {
        pos = path.at(si);
        track = ph >= 3 ? hdgIn : pos.crs;
        if (ph === 6) track = hdgIn + dYaw * L(yaw);
      }
      const wi = L(w);
      const ground = Gs[i] * (1 - f) + Gs[i + 1] * f;
      const gRef = (1 - wi) * ground + wi * gTGT;
      // leichte Turbulenz (deterministisch)
      const vi = L(v);
      const aglNow = L(agl);
      const onGround = aglNow < 0.3 && (ph === 4 || ph === 5 || ph === 6);
      const amp = onGround ? 0 : 0.25 + 0.75 * (vi / v0);
      const turbRoll =
        amp * 0.7 * (Math.sin(1.31 * tt) + 0.6 * Math.sin(2.93 * tt + 1.1) + 0.3 * Math.sin(5.17 * tt + 2.3));
      const turbPitch = amp * 0.35 * (Math.sin(1.07 * tt + 0.4) + 0.5 * Math.sin(3.41 * tt + 2.0));
      const turbYaw = amp * 0.3 * Math.sin(0.71 * tt + 0.9);
      const bob = ph >= 4 && ph <= 6 ? 0 : amp * 0.25 * Math.sin(0.93 * tt + 0.2);
      return {
        t: tt,
        s: ph >= 7 ? D + sdi : si,
        lat: pos.lat,
        lon: pos.lon,
        heading: track + turbYaw,
        track,
        gs: vi,
        agl: aglNow,
        alt: gRef + aglNow + (aglNow > 1 ? bob : 0),
        groundRef: gRef,
        pitch: L(pitch) + turbPitch,
        roll: L(bank) + turbRoll,
        phase: phaseNames[ph],
        phaseIndex: ph,
        onGround,
        distToGo: Math.max(0, D - si),
        distFromLz: sdi,
        distToIP: p.sIP - si,
      };
    },
  };
}

/**
 * Konstanter Anflug: Höhe = LZ-Elevation + Anflughöhe, gehalten bis zur Verzögerung.
 * Ragen Gelände/Hindernisse bis auf weniger als minClear an diese Höhe heran, wird lokal
 * (mit begrenzter Steig-/Sinkrate aus dem Geländeprofil Gtf) darüber geflogen.
 * Liefert ein Bodenreferenz-Profil G, so dass G + agl der geflogenen Höhe entspricht.
 */
export function levelProfile(Gtf, gTGT, agl, minClear) {
  const level = gTGT + agl;
  let maxExcess = 0;
  const G = new Float64Array(Gtf.length);
  for (let i = 0; i < Gtf.length; i++) {
    const req = Gtf[i] + minClear;
    maxExcess = Math.max(maxExcess, req - level);
    G[i] = Math.max(level, req) - agl;
  }
  return { G, level, maxExcess };
}
