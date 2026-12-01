// 버려도 되는 시안. 가짜 AI, 메모리 상태. 설계: ../tree-v2.md
// 핵심 규칙: 나무의 모든 자리는 심을 때 뽑은 씨앗(seed)으로 한 번에 정한다. 한번 붙인 획은 다시 건드리지 않는다.
const NS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const sv = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };

const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const f = (n) => Math.round(n * 10) / 10;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pt = (x, y) => ({ x, y });
function smooth(p) {
  const at = (i) => p[clamp(i, 0, p.length - 1)];
  let d = `M${f(p[0].x)} ${f(p[0].y)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
    d += `C${f(b.x + (c.x - a.x) / 6)} ${f(b.y + (c.y - a.y) / 6)} ${f(c.x - (e.x - b.x) / 6)} ${f(c.y - (e.y - b.y) / 6)} ${f(c.x)} ${f(c.y)}`;
  }
  return d;
}
const deg = Math.PI / 180;
const dir = (a) => pt(Math.sin(a * deg), -Math.cos(a * deg));
const go = (p, a, len) => pt(p.x + dir(a).x * len, p.y + dir(a).y * len);
const normal = (a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return pt(-(b.y - a.y) / l, (b.x - a.x) / l); };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* ───── 손그림 도구 ───── */
// 축 점 배열의 Catmull-Rom 곡선에서 x(0..N) 자리의 점
function curve(P, x) {
  const N = P.length - 1, i = clamp(Math.floor(x), 0, N - 1), t = x - i;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], e = P[Math.min(N, i + 2)];
  const q = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t * t * t);
  return pt(q('x'), q('y'));
}
const along = (P, k, m, t0 = 0) => Array.from({ length: m }, (_, i) => curve(P, k - 1 + lerp(t0, 1, i / (m - 1))));
function walk(pts, t) {
  const lens = pts.slice(1).map((p, i) => gap(p, pts[i]));
  let rest = t * lens.reduce((s, l) => s + l, 0), i = 0;
  while (i < lens.length - 1 && rest > lens[i]) rest -= lens[i++];
  const u = lens[i] ? rest / lens[i] : 0;
  return pt(lerp(pts[i].x, pts[i + 1].x, u), lerp(pts[i].y, pts[i + 1].y, u));
}
const path = (d, w, o, cls = '') => `<path${cls ? ` class="${cls}"` : ''} pathLength="1" d="${d}" stroke-width="${f(w)}" stroke-opacity="${Math.round(o * 100) / 100}"/>`;

// 한 줄: 끝이 살짝 넘치고, 낮게 떨고, 일부만 덧긋는다.
function hand(pts, r, w = 1, cls = '', over = true) {
  const len = pts.slice(1).reduce((s, p, i) => s + gap(p, pts[i]), 0) || 1;
  const n = Math.max(5, Math.round(len / 6));
  const base = Array.from({ length: n }, (_, i) => walk(pts, i / (n - 1)));
  const A = clamp(len * 0.012, 0.3, 1.1), p1 = r(), p2 = r();
  const shaky = base.map((p, i) => {
    const t = i / (n - 1), m = normal(base[Math.max(0, i - 1)], base[Math.min(n - 1, i + 1)]);
    const end = i === 0 || i === n - 1 ? 0.4 : 1;
    const o = A * end * (0.6 * Math.sin(2 * Math.PI * (1.3 * t + p1)) + 0.4 * Math.sin(2 * Math.PI * (3.1 * t + p2)));
    return pt(p.x + m.x * o, p.y + m.y * o);
  });
  const stretch = (p, from, by) => { const l = gap(p, from) || 1; return pt(p.x + ((p.x - from.x) / l) * by, p.y + ((p.y - from.y) / l) * by); };
  if (over) shaky[0] = stretch(shaky[0], shaky[1], r() * 1.5);
  shaky[n - 1] = stretch(shaky[n - 1], shaky[n - 2], 0.5 + r() * 2);
  const from = 0.1 * r(), to = 0.6 + 0.4 * r(), side = (0.5 + r() * 0.4) * (r() < 0.5 ? -1 : 1), nn = normal(base[0], base[n - 1]);
  const again = Array.from({ length: 6 }, (_, i) => { const p = walk(shaky, lerp(from, to, i / 5)); return pt(p.x + nn.x * side, p.y + nn.y * side); });
  return path(smooth(shaky), w * (0.85 + 0.3 * r()), 0.62 + 0.2 * r(), cls) + path(smooth(again), 0.6, 0.3, cls || 'ghost');
}
// 굵은 마디: 두 윤곽선. 빛은 왼쪽 위라 오른쪽 윤곽이 조금 진하다.
function tube(P, k, hwAt, r, { flare = false } = {}) {
  const t0 = k > 1 ? -0.08 : 0, center = along(P, k, 9, t0), phase = r() * 6;
  const side = (s) => center.map((p, i) => {
    const x = k - 1 + lerp(t0, 1, i / 8), m = normal(curve(P, Math.max(0, x - 0.1)), curve(P, Math.min(P.length - 1, x + 0.1)));
    const hw = hwAt(x) * (1 + 0.05 * Math.sin(phase + i * 1.7)) * s;
    return pt(p.x + m.x * hw, p.y + m.y * hw);
  });
  const left = side(-1), right = side(1);
  if (flare) {
    left.unshift(pt(P[0].x - hwAt(0) * 1.25, 541));
    right.unshift(pt(P[0].x + hwAt(0) * 1.25, 541));
  }
  return hand(left, r, 0.9, '', k === 1) + hand(right, r, 1.15, '', k === 1);
}
function bark(P, k, hwAt, r) {
  const len = gap(P[k - 1], P[k]), mean = (hwAt(k - 1) + hwAt(k)) / 2;
  const spot = (u, v) => {
    const p = curve(P, k - 1 + u), m = normal(curve(P, k - 1 + Math.max(0, u - 0.1)), curve(P, k - 1 + Math.min(1, u + 0.1)));
    const hw = hwAt(k - 1 + u);
    return pt(p.x + m.x * v * hw, p.y + m.y * v * hw);
  };
  let d = '';
  const count = clamp(Math.round((len * mean) / 45), 1, 6);
  for (let i = 0; i < count; i++) {
    const u = 0.1 + 0.8 * r(), v = clamp(-0.4 + 1.2 * r() ** 0.7, -0.5, 0.85), a = spot(u, v), l = 3 + r() * 5;
    d += `M${f(a.x)} ${f(a.y)}q${f((r() - 0.5) * 2)} ${f(-l / 2)} ${f((r() - 0.5) * l * 0.35)} ${f(-l)}`;
  }
  if (r() < 0.25) { const a = spot(0.5, 0.2); d += `M${f(a.x - 1.5)} ${f(a.y)}a1.5 2 0 1 0 3 0a1.5 2 0 1 0 -3 0`; }
  let out = path(d, 0.7, 0.45, 'after');
  if (mean > 4) {
    let h = '';
    const lines = 2 + Math.floor(r() * 3);
    for (let i = 0; i < lines; i++) {
      const u = 0.1 + 0.8 * r(), a = spot(u, 0.55), b = spot(Math.min(1, u + 3 / len), 0.9);
      h += `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`;
    }
    out += path(h, 0.6, 0.35, 'after');
  }
  return out;
}
// 잎 한 장: 잎자루 + 비대칭 아몬드 + 잎맥
function leafD(p, a, len, wid, r) {
  const base = go(p, a, 2.5), tip = go(base, a + (r() - 0.5) * 10, len), mid = go(base, a, 0.45 * len);
  const l = go(mid, a - 90, wid * (0.9 + 0.3 * r())), q = go(mid, a + 90, wid * (0.6 + 0.4 * r())), vein = go(base, a, 0.75 * len);
  return `M${f(p.x)} ${f(p.y)}L${f(base.x)} ${f(base.y)}Q${f(l.x)} ${f(l.y)} ${f(tip.x)} ${f(tip.y)}Q${f(q.x)} ${f(q.y)} ${f(base.x)} ${f(base.y)}L${f(vein.x)} ${f(vein.y)}`;
}
const leaf = (p, a, r, cls = 'after', len = 8 + r() * 2) => path(leafD(p, a + (r() - 0.5) * 40, len, 3.5 + r(), r), 0.8, 0.75, cls);
const bud = (spot, r) => leaf(spot.p, spot.a, r, 'node', 10);
// 몽글몽글한 잎 덩어리. 다 닫지 않는다.
function clump(c, rad, r) {
  const bumps = 6 + Math.floor(r() * 4), start = r() * 360, sweep = 300 + r() * 40, step = sweep / bumps;
  const at = (a, k) => go(c, a, rad * k);
  let p = at(start, 0.8 + r() * 0.35), d = `M${f(p.x)} ${f(p.y)}`;
  for (let i = 0; i < bumps; i++) {
    const a = start + step * (i + 1), end = at(a, 0.8 + r() * 0.35), ctl = at(a - step / 2, 1.35 + r() * 0.25);
    d += `Q${f(ctl.x)} ${f(ctl.y)} ${f(end.x)} ${f(end.y)}`;
  }
  for (let i = 0; i < 2 + Math.floor(r() * 2); i++) {
    const q = at(r() * 360, r() * 0.55), l = 3 + r() * 2;
    d += `M${f(q.x)} ${f(q.y)}q${f(l * 0.6)} ${f(-l * 0.7)} ${f(l)} ${f(l * 0.2)}`;
  }
  return path(d, 0.8, 0.6, 'after');
}

/* ───── 나무 기하: 심을 때 한 번 ───── */
const HABITS = {
  cone: { NT: 12, H: 380, lean: [1, 5], bends: [2, 4, 8], HW0: 9, K: [7, 9], u: [0.22, 0.92], ang: [72, 36], len: 140, top: 0.35, curl: () => 2 },
  fork: { NT: 10, H: 330, lean: [0, 6], bends: [1, 6, 10], HW0: 10, K: [6, 6], u: [0.15, 0.85], ang: [66, 34], len: 95, top: 0.6, curl: () => 2.5 },
  oak: { NT: 8, H: 250, lean: [0, 5], bends: [2, 10, 16], HW0: 13, K: [6, 7], u: [0.45, 0.95], ang: [84, 52], len: 170, top: 0.55, curl: (k) => (k <= 3 ? 3 : -4) },
  wind: { NT: 11, H: 320, lean: [9, 15], bends: null, HW0: 9, K: [6, 8], u: [0.28, 0.9], ang: [70, 40], len: 130, top: 0.5, curl: () => 2 },
};
const habitOf = (seed) => Object.keys(HABITS)[Math.floor(rng(hash(`${seed}|habit`))() * 4)];

function limbFrom(origin, angles, L0, decay) {
  const P = [origin], A = [angles[0]];
  angles.forEach((a, i) => { A.push(a); P.push(go(P[i], a, L0 * decay ** i)); });
  return { P, A };
}
function axisAt(axis, u) {
  const lens = axis.P.slice(1).map((p, i) => gap(p, axis.P[i]));
  let rest = u * lens.reduce((s, l) => s + l, 0), i = 0;
  while (i < lens.length - 1 && rest > lens[i]) rest -= lens[i++];
  const x = i + clamp(rest / lens[i], 0, 1);
  return { p: curve(axis.P, x), a: axis.A[i + 1], x };
}
const uOfNode = (axis, k) => {
  const lens = axis.P.slice(1).map((p, i) => gap(p, axis.P[i])), sum = lens.reduce((s, l) => s + l, 0);
  return lens.slice(0, k).reduce((s, l) => s + l, 0) / sum;
};

function build(seed, attempt) {
  const habit = habitOf(seed), H = HABITS[habit], safe = attempt === 'safe';
  const R = (key) => rng(hash(`${seed}|${attempt}|${key}`));
  const dice = (key) => { const r = R(key); return safe ? () => 0.5 : r; };
  const r = dice('form');
  const between = (a, b) => a + (b - a) * r();
  const coin = () => (r() < 0.5 ? -1 : 1);
  const leanSide = R('lean')() < 0.5 ? -1 : 1, lean = leanSide * between(...H.lean);
  const fork = habit === 'fork' ? { F: safe ? 3 : 3 + Math.floor(r() * 2), s: R('forkside')() < 0.5 ? -1 : 1 } : null;

  // 줄기
  const NT = H.NT, bends = {};
  if (habit === 'wind') bends[Math.round(NT * 0.55)] = -lean * between(0.5, 0.8);
  else for (let i = 0; i < H.bends[0]; i++) bends[2 + Math.floor(r() * (NT - 3))] = safe ? 0 : coin() * between(H.bends[1], H.bends[2]);
  if (fork) bends[fork.F + 1] = (bends[fork.F + 1] || 0) - fork.s * between(12, 18);
  const lens = Array.from({ length: NT }, (_, i) => ((H.H * 0.1) / (1 - 0.9 ** NT)) * 0.9 ** i);
  const t = { name: 't', P: [pt(400, 540)], A: [lean] };
  let turned = 0;
  for (let k = 1; k <= NT; k++) {
    turned += bends[k] || 0;
    const a = clamp(lean + turned + (r() - 0.5) * 6, -30, 30);
    t.A.push(a);
    t.P.push(go(t.P[k - 1], a, lens[k - 1]));
  }
  const flare = (s) => 1 + 1.4 * Math.max(0, 1 - s / 0.08) ** 2;
  t.hwS = (s) => lerp(H.HW0, 1.2, clamp(s, 0, 1) ** 0.8) * flare(s);
  t.hw = (x) => t.hwS(x / NT);
  const axes = [t];
  if (fork) {
    const NC = NT - fork.F, c = { name: 'c', P: [t.P[fork.F]], A: [] };
    let a = t.A[fork.F] + fork.s * between(20, 28);
    c.A.push(a);
    const shrink = between(0.85, 0.95);
    for (let k = 1; k <= NC; k++) {
      c.A.push(a);
      c.P.push(go(c.P[k - 1], a, lens[fork.F + k - 1] * shrink));
      a -= Math.sign(a) * Math.min(2, Math.abs(a));
    }
    const hw0 = t.hwS(fork.F / NT) * 0.85;
    c.hwS = (s) => lerp(hw0, 1.2, clamp(s, 0, 1) ** 0.8);
    c.hw = (x) => c.hwS(x / NC);
    c.base = fork.F;
    axes.push(c);
  }

  // 큰 가지 자리
  const K = safe ? H.K[0] : H.K[0] + Math.floor(r() * (H.K[1] - H.K[0] + 1));
  const more = habit === 'wind' ? leanSide : coin();
  const diff = safe ? 2 : 1 + Math.floor(r() * 3);
  const nLess = Math.max(2, Math.floor((K - diff) / 2)), nMore = K - nLess;
  const slots = [];
  for (const s of [more, -more]) {
    const n = s === more ? nMore : nLess;
    const axis = fork && s === fork.s ? axes[1] : t;
    const [u0, u1] = fork ? (s === fork.s ? [0.15, 0.85] : [fork.F / NT + 0.05, 0.92]) : H.u;
    for (let i = 0; i < n; i++) {
      const u = u0 + ((i + 0.5 + (r() - 0.5) * 0.4) / n) * (u1 - u0), rel = clamp((u - u0) / (u1 - u0), 0, 1);
      slots.push({ s, axis, u, rel });
    }
  }
  slots.sort((a, b) => a.u - b.u);
  slots.forEach((slot, q) => {
    const { s, axis, u, rel } = slot, g = dice(`b${q}`);
    const root = axisAt(axis, u), hwA = axis.hw(root.x);
    const origin = pt(root.p.x + Math.cos(root.a * deg) * s * hwA * 0.7, root.p.y + Math.sin(root.a * deg) * s * hwA * 0.7);
    const Lb = H.len * lerp(1, H.top, rel) * (0.8 + 0.4 * g()) * (habit === 'wind' ? (s === leanSide ? 1.2 : 0.75) : 1);
    const start = s * lerp(H.ang[0], H.ang[1], rel), elbowAt = 2 + Math.floor(g() * 3), elbow = safe ? 0 : (g() < 0.5 ? -10 : 10);
    let curl = 0;
    const angles = Array.from({ length: 8 }, (_, i) => {
      if (i) curl -= s * H.curl(i + 1);
      return start + curl + (g() - 0.5) * 10 + (i + 1 >= elbowAt ? elbow : 0);
    });
    const main = limbFrom(origin, angles, (Lb * 0.1) / (1 - 0.9 ** 8), 0.9);
    const hw0 = Math.min(0.7 * hwA, 6);
    main.hw = (x) => lerp(hw0, 0.6, clamp(x / 8, 0, 1));
    const fk = safe ? 4 : 3 + Math.floor(g() * 3);
    const after = main.A.slice(fk + 1), side = main.A[fk] >= after.reduce((sum, a) => sum + a, 0) / after.length ? 1 : -1;
    const rest = main.P.slice(fk + 1).reduce((sum, p, i) => sum + gap(p, main.P[fk + i]), 0);
    const turn = main.A[fk] + side * (25 + g() * 15);
    const arm = limbFrom(main.P[fk], [0, 1, 2, 3].map(() => turn + (g() - 0.5) * 12), (rest * 0.45 * 0.1) / (1 - 0.9 ** 4), 0.9);
    const armHw = main.hw(fk) * 0.8;
    arm.hw = (x) => lerp(armHw, 0.6, clamp(x / 4, 0, 1));
    Object.assign(slot, { P: main.P, A: main.A, hw: main.hw, main, arm, fk, key: `b${q}` });
    // 가지를 따라 파란 줄기가 지나갈 길
    const x = Math.floor(root.x);
    slot.lead = [...(axis.base ? t.P.slice(0, axis.base + 1) : []), ...axis.P.slice(axis.base ? 1 : 0, x + 1), root.p];
  });

  // 뿌리
  const M = safe ? 5 : 4 + Math.floor(r() * 4);
  let offs = [];
  if (safe) offs = [-70, -35, 20, 50, 78];
  else for (let tries = 0; offs.length < M && tries < 200; tries++) {
    const off = (offs.length % 2 ? -1 : 1) * between(15, 72);
    if (offs.every((o) => Math.abs(o - off) >= 14)) offs.push(off);
  }
  const roots = offs.map((off, m) => {
    const g = dice(`r${m}`), a0 = 180 + off;
    let a = a0;
    const angles = Array.from({ length: 6 }, (_, i) => {
      if (i) a += a < 180 ? Math.min(4, 180 - a) : -Math.min(4, a - 180);
      return a + (g() - 0.5) * 18;
    });
    const root = limbFrom(pt(400 + dir(a0).x * H.HW0 * 2, 542), angles, 20 + g() * 8, 0.88);
    root.fk = 2 + Math.floor(g() * 3);
    const turn = root.A[root.fk] + (root.A[root.fk] < 180 ? 1 : -1) * (25 + g() * 15);
    root.fork = limbFrom(root.P[root.fk], [turn, turn, turn], (20 + g() * 8) * 0.5, 0.88);
    root.key = `r${m}`;
    return root;
  });

  // 줄 → 획 차례표
  const trailTo = (axis, k) => [...(axis.base ? t.P.slice(0, axis.base + 1) : []), ...axis.P.slice(axis.base ? 1 : 0, k + 1)];
  const item = (key, end, trail, ms, paint, budAt) => ({ key, end, trail, ms, paint: (more_) => paint(R(key), more_), budAt });
  const dur = (a, b) => clamp(gap(a, b) * 6, 180, 520);

  let spurSide = R('spur')() < 0.5 ? -1 : 1;
  const spurs = [];
  const axisItem = (axis, k) => {
    const g = dice(`${axis.name}${k}s`), N = axis.P.length - 1, u = uOfNode(axis, k);
    if (safe || g() < 0.6) spurSide = -spurSide;
    const blocked = (s) => slots.some((b) => b.axis === axis && b.s === s && Math.abs(b.u - u) < 0.06);
    let side = blocked(spurSide) ? -spurSide : spurSide;
    const node = axis.P[k], a = axis.A[k], hw = axis.hw(k);
    const edge = pt(node.x + Math.cos(a * deg) * side * hw, node.y + Math.sin(a * deg) * side * hw);
    const turn = a + side * (35 + g() * 20);
    let tip = blocked(side) ? null : go(edge, turn, (22 - (8 * k) / N) * (0.8 + 0.4 * g()));
    if (tip && slots.some((b) => near(segs(b.main.P, 1), [[edge, tip]]) < 4)) tip = null;
    if (tip) spurs.push({ P: [edge, tip], axis, k });
    const nextLen = k < N ? gap(axis.P[k], axis.P[k + 1]) * 0.6 : 18, nextA = k < N ? axis.A[k + 1] : a;
    const paint = (g2, bare) => {
      let out = tube(axis.P, k, axis.hw, g2, { flare: axis === t && k === 1 })
        + hand([axis.P[k], go(axis.P[k], nextA, nextLen)], g2, 0.7)
        + bark(axis.P, k, axis.hw, g2);
      if (!bare && tip) out += hand([edge, tip], g2, 0.9, 'after') + leaf(walk([edge, tip], 0.6), turn + side * 55, g2);
      return out;
    };
    const end = tip ? { ...tip, a: turn } : { ...edge, a: turn };
    return { ...item(`${axis.name}${k}`, end, [...trailTo(axis, k), end], 420, paint, { p: end, a: turn }), axis, k };
  };
  const seedQ = [];
  if (fork) {
    for (let k = 1; k <= fork.F; k++) seedQ.push(axisItem(t, k));
    for (let i = 1; i <= NT - fork.F; i++) seedQ.push(axisItem(axes[1], i), axisItem(t, fork.F + i));
  } else for (let k = 1; k <= NT; k++) seedQ.push(axisItem(t, k));

  const twigItem = (key, from, turn, len, rad, trail) => {
    const tip = go(from, turn, len), c = go(tip, turn, rad * 0.6);
    return {
      ...item(key, { ...tip, a: turn }, [...trail, from, tip], 220, (g2) => hand([from, tip], g2, 0.85) + clump(c, rad, g2), { p: tip, a: turn }),
      twig: [from, tip], c, rad,
    };
  };
  const tops = [];
  const g8 = dice('top');
  for (let i = 0; i < 7; i++) {
    const axis = axes[i % axes.length], u = 0.76 + (i / 7) * 0.23, at = axisAt(axis, u), side = i % 2 ? 1 : -1;
    tops.push(twigItem(`top${i}`, at.p, at.a + side * (20 + g8() * 25), 14 + g8() * 10, 9 + g8() * 4, trailTo(axis, Math.floor(at.x))));
  }
  const crown = t.P[NT];
  tops.push({ ...item('crown', { ...crown, a: t.A[NT] }, trailTo(t, NT), 220, (g2) => clump(go(crown, t.A[NT], 7), 12, g2), { p: crown, a: t.A[NT] }), c: go(crown, t.A[NT], 7), rad: 12 });
  seedQ.push(...tops);

  const limbItem = (slot, limb, k, key, lead) => {
    const end = limb.P[k], last = k === limb.P.length - 1;
    const paint = (g2) => (limb.hw(k - 0.5) >= 1.6 ? tube(limb.P, k, limb.hw, g2) : hand(along(limb.P, k, 6), g2, 1));
    return item(key, { ...end, a: limb.A[k] }, [...lead, ...limb.P.slice(0, k + 1)], dur(limb.P[k - 1], end), paint,
      { p: end, a: last ? limb.A[k] : limb.A[k] + slot.s * 50 });
  };
  slots.forEach((slot) => {
    const { main, arm, fk, key, lead } = slot, g = dice(`${key}q`);
    const armLead = [...lead, ...main.P.slice(0, fk)];
    slot.first = limbItem(slot, main, 1, `${key}k1`, lead);
    const queue = [];
    for (let k = 2; k <= fk; k++) queue.push(limbItem(slot, main, k, `${key}k${k}`, lead));
    for (let i = 1; i <= Math.max(4, 8 - fk); i++) {
      if (i <= 4) queue.push(limbItem(slot, arm, i, `${key}a${i}`, armLead));
      if (fk + i <= 8) queue.push(limbItem(slot, main, fk + i, `${key}k${fk + i}`, lead));
    }
    slot.twigs = [];
    for (let i = 0; i < 12; i++) {
      const onArm = i % 2 === 1, limb = onArm ? arm : main, n = Math.floor(i / 2);
      const k = onArm ? 1 + (n % 4) : 3 + (n % 6), side = g() < 0.5 ? -1 : 1;
      const twig = twigItem(`${key}t${i}`, limb.P[k], limb.A[k] + side * (30 + g() * 25), 10 + g() * 8, 7 + g() * 5, [...(onArm ? armLead : lead), ...limb.P.slice(0, k)]);
      slot.twigs.push(twig);
      queue.push(twig);
    }
    for (const [limb, name, path_] of [[main, 'end', lead], [arm, 'aend', armLead]]) {
      const N = limb.P.length - 1, tip = limb.P[N], rad = 12 + g() * 3, c = go(tip, limb.A[N], rad * 0.5);
      const big = { ...item(`${key}${name}`, { ...tip, a: limb.A[N] }, [...path_, ...limb.P], 220, (g2) => clump(c, rad, g2), { p: tip, a: limb.A[N] }), c, rad };
      slot.twigs.push(big);
      queue.push(big);
    }
    slot.q = queue;
  });

  const rootQ = [];
  const rootItem = (root, limb, k, key, lead) => item(key, { ...limb.P[k], a: limb.A[k] }, [...lead, ...limb.P.slice(0, k + 1)], dur(limb.P[k - 1], limb.P[k]),
    (g2) => (limb === root && k <= 2 ? tube(limb.P, k, (x) => lerp(2.6, 1.2, x / 2), g2) : hand(along(limb.P, k, 6), g2, 0.95)), { p: limb.P[k], a: limb.A[k] + 70 });
  for (let round = 1; round <= 9; round++) {
    for (const root of roots) {
      if (round <= 6) rootQ.push(rootItem(root, root, round, `${root.key}k${round}`, []));
      const j = round - root.fk;
      if (j >= 1 && j <= 3) rootQ.push(rootItem(root, root.fork, j, `${root.key}f${j}`, root.P.slice(0, root.fk)));
    }
  }
  const gh = dice('hair');
  for (let k = 2; k <= 6; k++) {
    for (const side of [-1, 1]) {
      for (const root of roots) {
        const a = curve(root.P, k - gh() * 0.8), turn = root.A[k] + side * (25 + gh() * 50), b = go(a, turn, 3 + gh() * 9);
        rootQ.push(item(`${root.key}h${k}${side}`, { ...b, a: turn }, [...root.P.slice(0, k + 1), b], 160, (g2) => hand([a, b], g2, 0.65), { p: b, a: turn }));
      }
    }
  }

  return { seed, habit, safe, R, axes, trunk: t, slots, roots, spurs, tops, seedQ, rootQ };
}

// 넘친 줄: 고정된 40자리의 짧은 빗금만 진해진다.
function shadeItem(limbs, h, key) {
  const i = h % 40, limb = limbs[i % limbs.length], u = 0.12 + ((i * 0.618) % 0.8);
  const x = u * (limb.P.length - 1), p = curve(limb.P, x), k = Math.floor(x), a = limb.A[k + 1] + 28, b = go(p, a, 7);
  return { key: `${key}h${i}`, end: { ...b, a }, trail: [...limb.P.slice(0, k + 1), p, b], ms: 140, paint: () => path(`M${f(p.x)} ${f(p.y)}L${f(b.x)} ${f(b.y)}`, 0.6, 0.3), budAt: { p: b, a } };
}

/* ───── 겹침, 넘침 검사 ───── */
function segDist(a, b, c, d) {
  const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  const to = (p, q, s) => {
    const l = (s.x - q.x) ** 2 + (s.y - q.y) ** 2, t = l ? clamp(((p.x - q.x) * (s.x - q.x) + (p.y - q.y) * (s.y - q.y)) / l, 0, 1) : 0;
    return Math.hypot(p.x - q.x - t * (s.x - q.x), p.y - q.y - t * (s.y - q.y));
  };
  return Math.min(to(a, c, d), to(b, c, d), to(c, a, b), to(d, a, b));
}
const segs = (P, from = 0) => P.slice(from + 1).map((p, i) => [P[from + i], p]);
const near = (a, b) => Math.min(Infinity, ...a.flatMap((x) => b.map((y) => segDist(x[0], x[1], y[0], y[1]))));
function flaw(g) {
  const inside = (p, m = 0, y0 = 50, y1 = 528) => p.x - m >= 140 && p.x + m <= 660 && p.y - m >= y0 && p.y + m <= y1;
  for (const a of g.axes) if (!a.P.every((p, i) => i === 0 || inside(p, a.hw(i)))) return 'out axis';
  for (const s of g.slots) {
    if (![...s.main.P, ...s.arm.P].every((p) => inside(p))) return `out ${s.key}`;
    if (!s.twigs.every((tw) => inside(tw.c, tw.rad))) return `out twig ${s.key}`;
  }
  if (!g.spurs.every((s) => inside(s.P[1], 10)) || !g.tops.every((tw) => inside(tw.c, tw.rad))) return 'out top';
  if (!g.roots.every((r) => [...r.P.slice(1), ...r.fork.P.slice(1)].every((p) => inside(p, 0, 543, 738)))) return 'out root';
  const bodies = g.slots.map((s) => [...segs(s.main.P, 1), ...segs(s.arm.P, 1)]);
  for (let i = 0; i < g.slots.length; i++) {
    for (let j = i + 1; j < g.slots.length; j++) {
      const a = g.slots[i], b = g.slots[j];
      if (near(segs(a.main.P, 1), segs(b.main.P, 1)) < 12 || near(bodies[i], bodies[j]) < 5) return `${a.key}-${b.key}`;
      if (a.axis === b.axis && a.s === b.s && b.u - a.u < 0.07) return `u ${a.key}-${b.key}`;
    }
    const s = g.slots[i];
    for (const axis of g.axes) {
      const own = axis === s.axis ? Math.floor(axisAt(axis, s.u).x) : -9;
      for (let k = 1; k < axis.P.length; k++) {
        if (Math.abs(k - 1 - own) <= 1) continue;
        if (near(bodies[i], [[axis.P[k - 1], axis.P[k]]]) < axis.hw(k) + 3) return `${s.key}-${axis.name}${k}`;
      }
    }
  }
  for (let i = 0; i < g.roots.length; i++) {
    for (let j = i + 1; j < g.roots.length; j++) {
      if (near(segs(g.roots[i].P, 2), segs(g.roots[j].P, 2)) < 8) return `r${i}-r${j}`;
    }
  }
  return '';
}
function shape(seed) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const g = build(seed, attempt);
    if (!flaw(g)) return Object.assign(g, { attempt });
  }
  return build(seed, 'safe');
}
let lastHabit = null, fixed = null; // fixed 는 시험용 씨앗
const forced = () => { const m = /[?&]seed=(\d+)/.exec(location.search); return m ? Number(m[1]) >>> 0 : fixed; };
function pickSeed() {
  if (forced() !== null) return forced();
  const roll = () => Math.floor(Math.random() * 2 ** 32);
  for (let i = 0; i < 12; i++) {
    const seed = roll();
    if (habitOf(seed) !== lastHabit) return seed;
  }
  return roll();
}

/* ───── 상태와 그리기 ───── */
let state, geo, clock = 0, run = 0, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const blank = () => ({ title: '', notes: [], seedAt: 0, done: {}, boughs: 0, drawn: [], selected: 0, pushing: false });

function slot(ms) {
  if (still) return 0;
  const now = performance.now(), start = Math.max(now, clock);
  clock = start + ms;
  return start - now;
}
// 그림에 붙인다. 본선 → 껍질·잎(after) → 잎눈(node) 차례.
function attach(record, d, delay) {
  const g = record.make();
  const rush = !still && clock - performance.now() > 1500;
  const dur = rush ? 120 : d, gapMs = rush ? 60 : 140;
  const after = [...g.querySelectorAll('path.after')], node = g.querySelector('path.node');
  const tail = after.length ? after.length * 30 + gapMs : 0;
  const start = delay ?? slot(dur + tail + (node ? 260 : 0));
  g.querySelectorAll('path').forEach((p, i) => {
    let t = start, len = dur;
    if (p === node) { t = start + dur + tail; len = 260; }
    else if (p.classList.contains('after')) { t = start + dur + after.indexOf(p) * 30; len = gapMs; }
    else if (p.classList.contains('dash')) { t = start + i * 40; len = 140; }
    p.style.setProperty('--t', `${t}ms`);
    p.style.setProperty('--d', `${len}ms`);
  });
  if (g.classList.contains('lbl')) { g.style.setProperty('--t', `${start}ms`); g.style.setProperty('--d', '500ms'); }
  $(record.layer || 'strokes').append(g);
  record.g = g;
}
function draw(markup, d, { end, trail, delay } = {}) {
  const record = {
    d, end, trail,
    make: () => { const g = sv('g', { class: 's' }); g.innerHTML = markup; return g; }, // 숫자와 고정 속성만 든 문자열
  };
  state.drawn.push(record);
  attach(record, d, delay);
  return record;
}
function drawItem(item, answered, bare) {
  const markup = item.paint(bare) + (answered ? bud(item.budAt, geo.R(`${item.key}bud`)) : '');
  return draw(markup, item.ms, { end: item.end, trail: item.trail });
}
function label(words, x, y, anchor, className, turn = 0, layer) {
  const record = {
    d: 500, layer,
    make: () => {
      const g = sv('g', { class: 's lbl', stroke: 'none' }), text = sv('text', { x: f(x), y: f(y), 'text-anchor': anchor, class: className, transform: `rotate(${f(turn)} ${f(x)} ${f(y)})` });
      text.textContent = words;
      g.append(text);
      return g;
    },
  };
  state.drawn.push(record);
  attach(record, 500);
  return record;
}
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);

function sprout() {
  const r = geo.R('ground');
  const ground = Array.from({ length: 13 }, (_, i) => pt(220 + i * 30, 541 + (r() - 0.5) * 5));
  let grass = '';
  for (let i = 0; i < 7; i++) {
    const x = 400 + (i - 3) * (40 + r() * 8);
    grass += `M${f(x)} 540q${f((r() - 0.5) * 3)} ${f(-4 - r() * 3)} ${f((r() - 0.5) * 8)} ${f(-7 - r() * 6)}`;
  }
  draw(hand(ground, r, 1) + path(grass, 0.8, 0.6, 'after'), 520);
  const tip = pt(400, 522);
  draw(hand([pt(400, 540), pt(401, 531), tip], r, 1) + leaf(tip, 62, r, 'after', 9) + leaf(tip, -58, r, 'after', 9), 420);
  const strata = [610, 680, 750].map((y) => smooth(Array.from({ length: 13 }, (_, i) => pt(40 + i * 60, y + (r() - 0.5) * 6)))).join('');
  draw(`<path class="dash" d="${strata}" stroke-width="1" stroke-opacity=".16" stroke-dasharray="3 7"/>`, 140);
}

const fullSeed = () => state.seedAt >= geo.seedQ.length;
function takeSeed(answered, bare) {
  const item = geo.seedQ[state.seedAt++];
  if (item.axis) state.done[item.axis.name] = item.k;
  return drawItem(item, answered, bare);
}
// 가지를 뻗을 자리까지 줄기를 먼저 올린다(곁순 없이).
function seedTo(axis, k) {
  while ((state.done[axis.name] || 0) < k && !fullSeed()) takeSeed(false, true);
}
// 줄 하나 → 획 하나
function strokeFor(note, answered) {
  if (note.kind === 'seed') {
    if (answered && !fullSeed()) return takeSeed(true);
    const n = note.n++;
    return drawItem(geo.rootQ[n] || shadeItem(geo.roots, n - geo.rootQ.length, 'root'), answered);
  }
  const slot_ = geo.slots[note.q], n = note.n++;
  return drawItem(slot_.q[n] || shadeItem([slot_.main, slot_.arm], n - slot_.q.length, slot_.key), answered);
}

/* ───── 어긋난 가지 ───── */
function astray(end) {
  const side = Math.sign(end.x - 400) || 1;
  let turn = dir(end.a + 40).x * side >= dir(end.a - 40).x * side ? end.a + 40 : end.a - 40;
  const out = go(end, turn, 30);
  if (out.x < 140 || out.x > 660 || out.y < 50 || out.y > 738) turn = 2 * end.a - turn;
  const b = go(end, turn, 30), n = normal(end, b);
  const c = pt((end.x + b.x) / 2 + n.x * 3.6, (end.y + b.y) / 2 + n.y * 3.6);
  const at = (t) => pt((1 - t) ** 2 * end.x + 2 * (1 - t) * t * c.x + t * t * b.x, (1 - t) ** 2 * end.y + 2 * (1 - t) * t * c.y + t * t * b.y);
  let dashes = '';
  for (let i = 0; i < 7; i++) {
    const p = at(i / 7), q = at((i + 0.55) / 7);
    dashes += `<path class="dash" d="M${f(p.x)} ${f(p.y)}L${f(q.x)} ${f(q.y)}" stroke="var(--sepia)" stroke-width="1.2"/>`;
  }
  return { dashes, solid: `<path pathLength="1" d="M${f(end.x)} ${f(end.y)}Q${f(c.x)} ${f(c.y)} ${f(b.x)} ${f(b.y)}" stroke-width="1.2" stroke-opacity=".85"/>` };
}
function drop(record) {
  state.drawn.splice(state.drawn.indexOf(record), 1);
  record.g.classList.add('gone');
  setTimeout(() => record.g.remove(), still ? 0 : 200);
}

const WRONG = [
  [/리만\s*가설.*(증명|풀|해결)/u, '리만 가설은 아직 증명되지 않았어요. 1859년부터 지금까지 열린 문제예요.'],
  [/(무거운|무게가\s*큰).*(먼저|빨리|더\s*빨리)\s*(떨어|낙하)/u, '공기 저항이 없으면 무게와 상관없이 같은 가속도로 떨어져요. 이를 낙하의 보편성이라고 해요.'],
  [/태양이\s*지구\s*(주위|둘레)/u, '지구가 태양 주위를 돌아요.'],
  [/만리장성.*(우주|달)에서.*보/u, '만리장성은 폭이 좁아서 우주에서 맨눈으로는 거의 보이지 않아요.'],
];
const wrong = (text) => (text.endsWith('?') || /아직|않|아니|없|못|모르/.test(text) ? undefined : WRONG.find(([re]) => re.test(text))?.[1]);

/* ───── 가짜 미네르바 ───── */
const AGAIN = '방금 설명을 이제 내 말로 다시 설명해 보시겠어요? 용어를 꼭 쓰지 않아도 괜찮아요.';
const AGAIN_UNKNOWN = '지금까지 적은 생각을 내 말로 한두 문장에 묶어 보시겠어요?';
const TOPICS = {
  '물체는 왜 떨어질까?': {
    after: 3,
    questions: ['최근에 무언가 떨어지는 걸 본 장면 하나를 적어 볼까요?', '그때 물체는 어느 방향으로, 어떤 빠르기로 움직였나요?', '왜 하필 그 방향일까요? 원인이 무엇이라고 보세요?', '공기가 없다면 깃털과 쇠공은 어떻게 떨어질까요? 근거도 함께 적어 주세요.', '떨어지는 동안 속도는 어떻게 변하나요? 일정할까요?', '사과도 지구를 끌어당긴다면, 왜 지구는 사과 쪽으로 움직이지 않는 것처럼 보일까요?', '지금까지의 생각을 처음 듣는 사람에게 세 문장으로 설명해 보세요.'],
    explain: [
      '이 생각들은 오래된 물음과 이어져요. {아리스토텔레스}는 무거운 물체일수록 빨리 떨어진다고 봤어요. {갈릴레오 갈릴레이}는 경사면 실험과 사고 실험으로 이를 뒤집었어요. 공기 저항을 빼면 무게와 상관없이 모든 물체가 같은 가속도로 떨어진다는 것, 이를 {낙하의 보편성}이라고 해요. 지표 근처의 {중력 가속도}는 약 9.8 m/s²예요.',
      '{아이작 뉴턴}은 그 원인을 {만유인력}으로 설명했어요. 질량을 가진 두 물체는 서로 끌어당기고, 그 힘은 두 질량의 곱에 비례하고 거리의 제곱에 반비례해요(F = Gm₁m₂/r²). 사과가 지구를 당기는 힘은 지구가 사과를 당기는 힘과 크기가 같지만({작용 반작용 법칙}), 지구는 질량이 워낙 커서 거의 움직이지 않아요.',
      '무거운 물체가 더 빨리 떨어지지 않는 까닭은 {관성}이에요. 무거운 물체는 중력을 더 세게 받지만, 그만큼 속도를 바꾸기도 어려워요. 끌리는 정도를 정하는 {중력 질량}과 움직임에 버티는 정도를 정하는 {관성 질량}이 실험으로 재 보면 같아서, 식에서 서로 약분되어 가속도는 질량과 상관없어져요.',
      '{알베르트 아인슈타인}은 이 일치({등가 원리})에서 출발해 {일반 상대성 이론}을 세웠어요. 중력을, 질량과 에너지가 휘게 한 시공간 속에서 물체가 가장 곧은 길({측지선})을 따라가는 현상으로 본 거예요. 일상의 속도와 지구 정도의 중력에서는 뉴턴의 계산과 거의 같은 답을 줘요.',
    ],
  },
  '달은 왜 안 떨어질까?': {
    after: 3,
    questions: ['달도 지구의 중력을 받을까요? 그렇게 생각하는 이유는요?', '그렇다면 달은 왜 지구로 떨어지지 않을까요?', '공을 수평으로 점점 더 세게 던지면, 떨어지는 지점은 어떻게 달라질까요?', '달이 지금보다 훨씬 느리게 움직인다면 어떻게 될까요?', '우주정거장 안에서 사람이 떠다니는 이유를 같은 원리로 설명할 수 있을까요?'],
    explain: [
      '사실 달은 지금도 지구 쪽으로 떨어지고 있어요. 다만 동시에 궤도를 따라 옆으로 초속 약 1 km로 움직이고 있어요. {관성}({뉴턴의 제1법칙}) 때문에 달은 곧게 나아가려 하고, 지구의 {만유인력}이 그 직선을 계속 지구 쪽으로 휘게 해요. 떨어지는 만큼 옆으로도 나아가서 거리가 거의 그대로 유지되는 것, 이것이 {궤도 운동}이고 곧 {자유 낙하}예요.',
      '뉴턴은 {뉴턴의 대포}라는 사고 실험으로 이를 보였어요. 높은 산에서 대포알을 점점 빠르게 쏘면 점점 멀리 떨어지다가, 어떤 빠르기를 넘으면 둥근 땅이 휘어 내려가는 만큼 계속 앞으로 나아가 지구를 한 바퀴 돌아요. 공기 저항을 빼면 지표 가까이에서 그 빠르기는 초속 약 7.9 km이고, 이를 {제1 우주 속도}라고 해요.',
      '뉴턴은 달까지의 거리가 지구 반지름의 약 60배이니, {역제곱 법칙}이 맞다면 달이 받는 중력 가속도는 지표의 약 1/3600이어야 한다고 계산했어요. 달의 궤도 운동에서 구한 값과 들어맞았고, 사과를 떨어뜨리는 힘과 달을 붙잡는 힘이 같은 힘임을 보였어요. 국제우주정거장 안에서 몸이 뜨는 것도 중력이 없어서가 아니라 정거장과 함께 자유 낙하하기 때문이에요.',
    ],
  },
  '깃털은 왜 천천히 떨어질까?': {
    after: 2,
    questions: ['깃털이 떨어질 때 무엇이 깃털의 움직임을 방해할까요?', '같은 깃털을 꽉 뭉치면 떨어지는 모습이 어떻게 달라질까요?', '빗방울은 아주 높은 구름에서 떨어지는데도 왜 크게 위험하지 않을까요?', '공기가 없는 달에서 깃털과 망치를 함께 떨어뜨리면 어떻게 될까요?'],
    explain: [
      '깃털에도 돌멩이와 같은 {중력 가속도}가 작용해요. 차이를 만드는 것은 {공기 저항}, 곧 {항력}이에요. 항력은 물체가 공기를 밀어내며 받는 힘이라 빠를수록 커지고(빠를 때는 대략 속도의 제곱에 비례해요), 공기를 맞는 단면적이 넓을수록 커져요. 깃털은 무게에 비해 넓고 성겨서 항력이 금방 무게만큼 커져요.',
      '떨어지며 빨라지면 항력이 커지고, 항력이 무게와 같아지는 순간 {알짜힘}이 0이 되어 더는 빨라지지 않아요({뉴턴의 제2법칙}). 이때의 빠르기를 {종단 속도}라고 해요. 깃털의 종단 속도는 아주 낮고, 팔다리를 펼친 스카이다이버는 시속 200 km 안팎이에요. 깃털을 뭉치면 무게는 그대로인데 단면적이 줄어 종단 속도가 올라가요.',
      '공기를 없애면 차이는 사라져요. 1971년 {아폴로 15호}의 데이비드 스콧은 달 표면에서 망치와 매의 깃털을 함께 떨어뜨렸고, 둘은 동시에 땅에 닿았어요. 갈릴레이가 말한 {낙하의 보편성}을 공기가 거의 없는 곳에서 보여 준 장면이에요.',
    ],
  },
};
function topic(title) {
  if (TOPICS[title]) return TOPICS[title];
  const x = cut(title, 12);
  return {
    after: 3,
    unknown: true,
    questions: [`“${x}”에 대해 이미 알고 있는 것 하나를 적어 볼까요?`, '그 내용은 어디서 처음 접했나요? 그때 어떻게 이해했나요?', '왜 그렇게 된다고 생각하세요? 원인을 한 가지 짚어 보세요.', '그 생각이 틀렸다면, 무엇을 보면 알 수 있을까요?', '일상에서 비슷한 현상을 본 적이 있나요?', '아직 헷갈리는 부분은 어디인가요?', '처음 듣는 사람에게 세 문장으로 설명해 보세요.'],
    explain: [`이 시안에는 “${x}”에 대한 설명이 준비되어 있지 않아요. 실제 앱이라면 이 자리에서 적은 생각을 정리하고, 관련된 이론과 용어의 이름을 들어 설명합니다.`],
  };
}
function question(note) {
  if (note.again) note.open = topic(note.title).unknown ? AGAIN_UNKNOWN : AGAIN;
  else if (note.kind === 'seed' && fullSeed()) note.open = null;
  else note.open = topic(note.title).questions[note.ask] || null;
  refresh();
}
// {용어}는 dfn 으로. 글은 모두 textContent 로 들어간다.
const rich = (text) => el('p', {}, ...text.split(/\{([^}]+)\}/).map((part, i) => (i % 2 ? el('dfn', {}, part) : part)));
function explain(note) {
  note.explained = true;
  note.again = true;
  const mine = el('p', {}, `지금까지 이렇게 적었어요. ${note.answers.map((a) => `“${cut(a, 40)}”`).join(' ')}`);
  const li = el('li', { className: 'explain', ariaLabel: '미네르바의 설명' }, el('p', { className: 'who' }, '미네르바'), mine, ...topic(note.title).explain.map(rich));
  note.list.append(li);
  question(note);
  const box = $('notes'); // 긴 설명은 처음부터 보이게
  box.scrollTop += li.getBoundingClientRect().top - box.getBoundingClientRect().top - 30;
}
function later(fn, ms) {
  const mine = run;
  if (still) return fn();
  setTimeout(() => mine === run && fn(), ms);
}

/* ───── 화면 ───── */
const current = () => state.notes[state.selected];
function strand(record, grow) {
  $('strand').replaceChildren();
  if (!record?.trail) return;
  const p = record.trail.map((q, i, all) => {
    const n = normal(all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]);
    return pt(q.x + n.x * 1.6, q.y + n.y * 1.6);
  });
  const line = sv('path', { d: smooth(p), pathLength: 1 });
  if (grow && !still) { line.setAttribute('class', 'grow'); line.style.setProperty('--t', `${Math.max(0, clock - performance.now())}ms`); }
  $('strand').append(line);
}
const lastOf = (note) => note?.last;
function nextItem(note) {
  if (note.kind === 'seed') return fullSeed() ? null : geo.seedQ[state.seedAt];
  return geo.slots[note.q].q[note.n];
}
function refresh() {
  const note = current(), input = $('write');
  $('empty').style.display = note ? 'none' : '';
  $('where').textContent = !note ? '심을 궁금증' : state.pushing ? '새 궁금증' : cut(note.title, 20);
  input.placeholder = !note ? '궁금한 것 하나 (예: 물체는 왜 떨어질까?)…' : state.pushing ? '더 알고 싶은 것…' : note.open ? '내 말로 답하기…' : '한 줄 쓰기…';
  $('ask').replaceChildren(...(note?.open && !state.pushing ? [el('small', {}, '미네르바'), note.open] : []));
  const full = Boolean(geo) && state.boughs >= geo.slots.length;
  $('push').hidden = !note || full;
  $('other').hidden = !note?.open;
  $('full').hidden = !full;
  state.notes.forEach((n, i) => n.button.setAttribute('aria-pressed', i === state.selected));
  // 이름은 지금 쓰는 가지 것만. 겹쳐 뭉개지지 않는다.
  state.notes.forEach((n, i) => { if (n.name) n.name.g.style.display = i === state.selected ? '' : 'none'; });
  $('hint').replaceChildren();
  const next = note?.open && nextItem(note);
  if (next) $('hint').append(sv('path', { d: leafD(next.budAt.p, next.budAt.a, 10, 4, () => 0.5), fill: 'none', stroke: 'var(--lead)', 'stroke-dasharray': '1.5 2', opacity: 0.35 }));
}
function select(i) {
  state.selected = i;
  state.pushing = false;
  refresh();
  strand(lastOf(current()));
}
function section(note) {
  const index = state.notes.length;
  Object.assign(note, { n: 0, ask: 0, open: null, answers: [], explained: false, again: false });
  note.button = el('button', { type: 'button', onclick: () => { select(index); $('write').focus(); }, onfocus: () => strand(lastOf(note)) }, note.title);
  note.list = el('ol');
  $('notes').append(el('section', {}, el(note.kind === 'seed' ? 'h1' : 'h2', {}, note.button), note.list));
  state.notes.push(note);
}
const seen = (node) => { const box = $('notes'); box.scrollTop += node.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + 30; };

function plant(title) {
  state.title = title;
  geo = shape(pickSeed());
  lastHabit = geo.habit;
  if (!still) console.info('tree seed', geo.seed, geo.habit);
  section({ title, kind: 'seed' });
  sprout();
  label(cut(title, 15), 362, 530, 'end', 'seed');
  refresh();
  later(() => question(state.notes[0]), 700);
}
function push(title) {
  const q = state.boughs++, limb = geo.slots[q], note = { title, kind: 'bough', q };
  seedTo(limb.axis, Math.ceil(limb.u * (limb.axis.P.length - 1)));
  const first = drawItem(limb.first, false);
  // 이름은 가지를 따라 바로 위에 손글씨처럼 적는다.
  const a = limb.A[3] * deg, up = 5 + limb.hw(2), turn = clamp(limb.A[3] - 90 * limb.s, -65, 65);
  const name = label(cut(title, 11), limb.P[1].x - Math.cos(a) * limb.s * up, limb.P[1].y - Math.sin(a) * limb.s * up, limb.s < 0 ? 'end' : 'start', 'name', turn, 'names');
  section(note);
  note.name = name;
  note.last = first;
  state.selected = state.notes.length - 1;
  state.pushing = false;
  strand(first, true);
  question(note);
  seen(note.list);
}
function write(text) {
  const note = current(), asked = note.open;
  const answered = Boolean(asked) && !text.endsWith('?') && text.replace(/\s/g, '').length >= 4;
  const record = strokeFor(note, answered);
  note.last = record;
  const mark = el('span', { className: 'mk', ariaHidden: 'true' });
  const li = el('li', { className: answered ? 'answer' : 'free' });
  if (answered) li.append(el('span', { className: 'q' }, asked));
  li.append(el('span', { className: 'tx' }, mark, text));
  li.onmouseenter = () => strand(record);
  li.onmouseleave = () => strand(lastOf(current()));
  note.list.append(li);
  strand(record, true);
  const fix = wrong(text);
  if (fix) stray(note, li, record, fix);
  seen(li);
  if (answered) {
    note.open = null;
    if (!note.again) note.ask++;
    note.again = false;
    note.answers.push(text);
    const tell = !note.explained && note.answers.length >= topic(note.title).after;
    later(() => (tell ? explain(note) : question(note)), 900);
  }
  refresh();
}
function otherQuestion() {
  const note = current();
  if (note.again) note.again = false;
  else note.ask++;
  question(note);
}

function stray(note, li, record, fix) {
  const shape_ = astray(record.end);
  const wait = still ? 0 : Math.max(0, clock - performance.now()) + 600;
  const dashed = draw(shape_.dashes, 140, { delay: wait });
  li.classList.add('open');
  const box = el('div', { className: 'fix' });
  const words = el('div', {}, `미네르바  ${fix}`);
  const actions = el('div');
  const close = () => { box.remove(); li.classList.remove('open'); };
  const choose = () => actions.replaceChildren(
    el('button', { type: 'button', onclick: () => { drop(dashed); close(); $('write').focus(); } }, '지우기'),
    el('button', { type: 'button', onclick: edit }, '내 말로 고쳐 쓰기'),
  );
  const merge = (text) => {
    const solid = draw(shape_.solid, 360, { end: record.end, trail: record.trail });
    later(() => drop(dashed), 360);
    close();
    const rewrite = el('li', { className: 'rewrite' }, el('span', { className: 'tx' }, el('span', { className: 'mk', ariaHidden: 'true' }), text));
    rewrite.onmouseenter = () => strand(solid);
    rewrite.onmouseleave = () => strand(lastOf(current()));
    li.after(rewrite);
    seen(rewrite);
  };
  function edit() {
    const input = el('input', { type: 'text', maxLength: 200, autocomplete: 'off', placeholder: '이해한 대로 다시 적기…', ariaLabel: '내 말로 고쳐 쓰기' });
    const submit = () => {
      const text = input.value.trim();
      if (!text) return;
      if (wrong(text)) { words.textContent = `미네르바  아직 그대로예요. ${fix}`; return; }
      merge(text);
      $('write').focus();
    };
    input.onkeydown = (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'Escape') choose();
    };
    actions.replaceChildren(input, el('button', { type: 'button', onclick: submit }, '합치기'));
    input.focus();
  }
  box.append(words, actions);
  choose();
  li.append(box);
  note.rewrite = merge;
}

function enter(raw) {
  const text = raw.trim();
  if (!text) return false;
  if (!current()) plant(text);
  else if (state.pushing) push(text);
  else write(text);
  return true;
}
function reset() {
  run++;
  clock = 0;
  state = blank();
  geo = null;
  for (const id of ['strokes', 'names', 'hint', 'strand', 'notes']) $(id).replaceChildren();
  busy(false);
  refresh();
}
function busy(on) {
  for (const id of ['write', 'push', 'other', 'example', 'replay']) $(id).disabled = on;
}

/* ───── 예시 ───── */
const EXAMPLE = [
  ['plant', '물체는 왜 떨어질까?'],
  ['line', '나무에서 사과가 떨어지는 걸 봤다.'],
  ['line', '손을 놓으면 연필도 바닥으로 간다?'],
  ['line', '곧장 아래로, 무거운 물체가 먼저 떨어진다.'],
  ['rewrite', '공기만 없으면 무거운 것도 가벼운 것도 같이 떨어진다.'],
  ['line', '지구가 무언가를 끌어당기는 것 같다.'],
  ['line', '지구가 질량 있는 것을 당기는데, 무거우면 그만큼 움직이기도 어려워서 결국 다 같이 떨어진다.'],
  ['line', '빗방울도 돌멩이도 다 아래로 간다?'],
  ['push', '달은 왜 안 떨어질까?'],
  ['line', '지구가 달도 끌어당기긴 할 것 같다.'],
  ['line', '옆으로 아주 빨리 움직여서 떨어지는 만큼 비껴 간다.'],
  ['line', '아주 세게 던진 공은 땅이 둥글어서 계속 빗나갈 것 같다.'],
  ['line', '달은 계속 떨어지는 중인데 옆으로 가는 속도 때문에 지구를 돈다.'],
  ['push', '깃털은 왜 천천히 떨어질까?'],
  ['line', '공기가 깃털을 받쳐 준다.'],
  ['line', '뭉치면 공기를 덜 받아서 빨리 떨어질 것 같다.'],
  ['line', '빨라질수록 공기 저항이 커져서 무게와 같아지면 더는 안 빨라진다.'],
  ['select', 0],
  ['line', '떨어질수록 점점 빨라진다.'],
  ['line', '사과도 지구를 당기지만 지구가 너무 무거워서 티가 안 난다.'],
];
function act([kind, value]) {
  if (kind === 'plant') plant(value);
  else if (kind === 'push') push(value);
  else if (kind === 'select') select(value);
  else if (kind === 'rewrite') current().rewrite?.(value);
  else write(value);
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const settle = () => sleep(still ? 250 : Math.max(0, clock - performance.now()) + 1100);
async function play(steps) {
  reset();
  const mine = run;
  busy(true);
  for (const step of steps) {
    act(step);
    await settle();
    if (mine !== run) return;
  }
  busy(false);
}
async function replay() {
  const mine = ++run;
  busy(true);
  clock = 0;
  $('strokes').replaceChildren();
  $('names').replaceChildren();
  $('strand').replaceChildren();
  const each = Math.min(120, 8000 / Math.max(1, state.drawn.length));
  for (const record of state.drawn) attach(record, each);
  await settle();
  if (mine !== run) return;
  busy(false);
  state.notes.forEach((n) => question(n));
  strand(lastOf(current()));
}

/* ───── 시험용 ───── */
function crowded() {
  const words = ['빛은 곧게 나아간다', '그림자는 빛이 막힌 곳이다', '물은 낮은 곳으로 흐른다', '소리는 떨림이다', '뜨거운 공기는 위로 간다', '얼음은 물에 뜬다', '자석은 철을 당긴다', '낮과 밤은 지구가 돌아서 생긴다', '무지개는 빛이 나뉜 것이다', '비는 구름에서 온다', '바람은 공기의 움직임이다', '식물은 빛을 먹는다'];
  const steps = [['plant', '빽빽한 나무 시험']];
  for (let i = 0; i < 100; i++) {
    if (i && i % 10 === 0 && i <= 60) steps.push(['push', `갈래 ${words[(i / 10) % 12].slice(0, 6)}`]);
    if (i === 70) steps.push(['select', 0]);
    steps.push(['line', words[i % 12]]);
  }
  return steps;
}
function fill(n) {
  const was = still;
  still = true;
  reset();
  if (n === 'max') {
    plant('가장 많이 자란 나무');
    geo.slots.forEach((_, q) => push(`갈래 ${q + 1}`));
    while (!fullSeed()) takeSeed(true);
    for (const note of state.notes.slice(1)) while (note.n < geo.slots[note.q].q.length + 3) strokeFor(note, false);
    while (state.notes[0].n < geo.rootQ.length + 40) strokeFor(state.notes[0], false);
    select(0);
  } else {
    let lines = 0;
    for (const step of crowded()) {
      if (step[0] === 'line' && ++lines > n) break;
      act(step);
    }
  }
  still = was;
}
function check() {
  const was = still;
  still = true;
  let ok = true;
  const fail = (message) => { ok = false; console.assert(false, message); };
  const strokes = () => $('strokes').innerHTML.replace(/ style="[^"]*"/g, '');
  const steps = crowded();
  fixed = 7;
  reset(); steps.forEach(act); const one = strokes();
  reset(); steps.forEach(act);
  if (one !== strokes()) fail('같은 씨앗 같은 행동인데 획이 다름');
  reset(); steps.slice(0, 40).forEach(act);
  const before = [...$('strokes').children].map((g) => [g, g.outerHTML]);
  steps.slice(40).forEach(act);
  if (!before.every(([g, html], i) => $('strokes').children[i] === g && g.outerHTML === html)) fail('이미 그린 획이 바뀜');
  const r = rng(hash('check')), seeds = [0, 1, 7, 123, 4294967295, ...Array.from({ length: 500 }, () => Math.floor(r() * 2 ** 32))];
  const table = {}, sample = {};
  for (const seed of seeds) {
    const g = shape(seed), row = (table[g.habit] ||= { total: 0, first: 0, safe: 0 });
    row.total++;
    if (g.attempt === 0) { row.first++; sample[g.habit] ??= seed; }
    if (g.safe) row.safe++;
    const problem = flaw(g);
    if (problem) fail(`${seed} ${g.habit}: ${problem}`);
  }
  console.log(JSON.stringify(table), 'habit seeds', JSON.stringify(sample));
  if (Object.values(table).reduce((s, row) => s + row.safe, 0) > seeds.length * 0.02) fail('안전값이 너무 많음');
  for (const seed of [1, 2, 3, 123, 4294967295]) {
    fixed = seed;
    reset(); plant('시험'); question(state.notes[0]);
    for (let i = 0; i < 3; i++) takeSeed(true);
    const young = $('strokes').getBBox();
    reset(); fill('max'); still = true;
    const box = $('strokes').getBBox();
    if (box.x < 40 || box.x + box.width > 760 || box.y < 40 || box.y + box.height > 760) fail(`${seed}: 최대 크기 ${f(box.x)} ${f(box.y)} ${f(box.width)} ${f(box.height)}`);
    if (young.height < 60) fail(`${seed}: 어린 나무가 너무 작음`);
  }
  fixed = null;
  still = was;
  reset();
  console.log(ok ? 'check ok' : 'check failed');
}

/* ───── 연결 ───── */
$('write').addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.pushing) { state.pushing = false; refresh(); return; }
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  if (enter(e.target.value)) e.target.value = '';
});
$('push').onclick = () => { state.pushing = !state.pushing; refresh(); $('write').focus(); };
$('other').onclick = () => { otherQuestion(); $('write').focus(); };
$('example').onclick = () => play(EXAMPLE);
$('replay').onclick = () => state.drawn.length && replay();
let armed;
$('reset').onclick = (e) => {
  const button = e.target;
  clearTimeout(armed);
  if (button.dataset.armed) { delete button.dataset.armed; button.textContent = '처음부터'; reset(); return; }
  button.dataset.armed = '1';
  button.textContent = '한 번 더 누르면 지워져요';
  armed = setTimeout(() => { delete button.dataset.armed; button.textContent = '처음부터'; }, 3000);
};

reset();
if (location.search.includes('check')) check();
const filled = /[?&]fill=(\d+|max)/.exec(location.search);
if (filled) fill(filled[1] === 'max' ? 'max' : Number(filled[1]));
if (location.search.includes('fill100')) document.querySelector('.tools').prepend(el('button', { type: 'button', onclick: () => play(crowded()) }, '빽빽하게'));
