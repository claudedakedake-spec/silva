// 숲 밖의 둘레 그림: 판의 섬, 구름, 언덕, 풀 끝, 찢은 종이, 연필선, 역할 표시.
// DOM 을 쓰지 않고, 문자열에는 숫자와 색만 들어간다 (사용자 글자를 받지 않는다).
import { PRESETS, rng, smooth, SPECIES } from './art.js';

const f = (n) => Math.round(n * 10) / 10;
const TAU = Math.PI * 2;
const between = (r, a, b) => a + (b - a) * r();
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const stroke = (d, color, width, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${extra}/>`;
const oval = (x, y, rx, ry) => `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0Z`;
const blob = (r, x, y, rx, ry, n = 9, jit = 0.14) => smooth(Array.from({ length: n }, (_, i) => {
  const a = i / n * TAU;
  const k = 1 + (r() - 0.5) * 2 * jit;
  return { x: x + Math.cos(a) * rx * k, y: y + Math.sin(a) * ry * k };
}), true);
const poly = (list) => list.map((p) => `${f(p.x)} ${f(p.y)}`).join('L');

const TURF = { science: ['#AFC88E', '#C6D8A9', '#9DB97E'], history: ['#BEC27C', '#D6D494', '#AEB36C'] };
const GROVE = { science: null, history: ['#8E8A4C', '#A9A45C', '#C4BC74'] }; // 노을 언덕 위의 나무는 올리브빛
const HILLS = { science: ['#D3E2DA', '#BCCFA5', '#A3BD86', '#86A26A'], history: ['#E9C3A6', '#D9A98A', '#C79474', '#A8795C'] };
const LEAVES = ['#5F8449', '#7A9E5A', '#A7C27F'];
const sceneKey = (scene) => (scene === 'history' ? 'history' : 'science');

/* ───── 판의 섬 ───── */
const EDGE = 64; // 카드 상자 바깥으로 적어도 이만큼은 풀밭

function inside(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

// 카드 상자 [{x,y,w,h}] → 섬 윗면 둘레, 절벽 깊이, 장식 자리, 그림이 차지하는 상자. 모두 카드와 같은 좌표.
export function plateauShape(rects, seed, min = { w: 0, h: 0 }) {
  const r = rng(seed);
  const list = rects.length ? rects : [{ x: 0, y: 0, w: 232, h: 72 }];
  let x0 = Math.min(...list.map((c) => c.x));
  let x1 = Math.max(...list.map((c) => c.x + c.w));
  let y0 = Math.min(...list.map((c) => c.y));
  let y1 = Math.max(...list.map((c) => c.y + c.h));
  const growX = Math.max(0, min.w - 2 * EDGE - (x1 - x0)) / 2;
  const growY = Math.max(0, min.h - 2 * EDGE - (y1 - y0)) / 2;
  x0 -= growX + EDGE; x1 += growX + EDGE; y0 -= growY + EDGE; y1 += growY + EDGE;
  // 둥근 네모의 반지름이 3.4 × EDGE 보다 작으면 카드 모서리는 늘 안에 있다.
  const rad = Math.min(180, (x1 - x0) / 2, (y1 - y0) / 2);

  // 위 → 오른쪽 → 아래 → 왼쪽으로 돌며 점과 바깥 방향을 모은다.
  const base = [];
  const line = (ax, ay, bx, by, nx, ny) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 54));
    for (let i = 0; i < n; i++) base.push({ x: ax + ((bx - ax) * i) / n, y: ay + ((by - ay) * i) / n, nx, ny });
  };
  const arc = (cx, cy, from) => {
    for (let i = 0; i < 4; i++) {
      const a = from + (i / 4) * (Math.PI / 2);
      base.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad, nx: Math.cos(a), ny: Math.sin(a) });
    }
  };
  line(x0 + rad, y0, x1 - rad, y0, 0, -1);
  arc(x1 - rad, y0 + rad, -Math.PI / 2);
  line(x1, y0 + rad, x1, y1 - rad, 1, 0);
  arc(x1 - rad, y1 - rad, 0);
  line(x1 - rad, y1, x0 + rad, y1, 0, 1);
  arc(x0 + rad, y1 - rad, Math.PI / 2);
  line(x0, y1 - rad, x0, y0 + rad, -1, 0);
  arc(x0 + rad, y0 + rad, Math.PI);

  // 바깥으로만 울퉁불퉁하게: 느린 물결 둘과 작은 흔들림.
  const [p1, p2] = [r() * TAU, r() * TAU];
  const points = base.map((p, i) => {
    const t = (i / base.length) * TAU;
    const out = 16 + 13 * Math.sin(3 * t + p1) + 8 * Math.sin(7 * t + p2) + (r() - 0.5) * 9;
    return { x: p.x + p.nx * Math.max(0, out), y: p.y + p.ny * Math.max(0, out) };
  });

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const depth = Math.max(80, Math.min(200, (right - left) * 0.16));
  const box = { x: left - 6, y: top - 12, w: right - left + 12, h: bottom - top + depth + 56 };

  // 장식: 칸마다 하나씩 흩고, 카드와 그 둘레에는 두지 않는다.
  const cell = Math.max(70, Math.sqrt(((right - left) * (bottom - top)) / 150));
  const spots = [];
  for (let y = top + cell / 2; y < bottom; y += cell) {
    for (let x = left + cell / 2; x < right; x += cell) {
      const s = { x: x + (r() - 0.5) * cell * 0.8, y: y + (r() - 0.5) * cell * 0.8 };
      const within = (d) => [[d, 0], [-d, 0], [0, d], [0, -d]].every(([dx, dy]) => inside(points, s.x + dx, s.y + dy));
      if (!within(20)) continue;
      const roll = r();
      const back = y < top + (bottom - top) * 0.45 && !within(80) && within(34);
      s.type = back && roll < 0.3 ? 'tree' : !within(70) && roll < 0.55 ? 'bush' : roll < 0.55 ? 'tuft' : roll < 0.9 ? 'flowers' : 'stone';
      s.r = s.type === 'tree' ? 56 : s.type === 'bush' ? 30 : 14;
      if (list.some((c) => s.x > c.x - 16 - s.r && s.x < c.x + c.w + 16 + s.r && s.y > c.y - 16 - s.r && s.y < c.y + c.h + 16 + s.r)) continue;
      s.order = r();
      spots.push(s);
    }
  }
  const decor = spots.sort((a, b) => a.order - b.order).slice(0, 120).sort((a, b) => a.y - b.y);
  return { points, depth, box, decor };
}

export function plateau({ rects, seed, scene, species, min }) {
  const { points, depth, box, decor } = plateauShape(rects, seed, min);
  const p = PRESETS[sceneKey(scene)];
  const [turf, lit, shade] = TURF[sceneKey(scene)];
  const flower = SPECIES[species] || SPECIES.cherry;
  const r = rng(seed ^ 0x5bd1e995);
  const n = points.length;
  let li = 0;
  let ri = 0;
  points.forEach((q, i) => { if (q.x < points[li].x) li = i; if (q.x > points[ri].x) ri = i; });
  const front = [];
  for (let i = ri; ; i = (i + 1) % n) { front.push(points[i]); if (i === li) break; }
  front.reverse(); // 왼쪽 → 오른쪽
  const L = front[0].x;
  const W = front.at(-1).x - L || 1;

  // 절벽: 가운데가 깊고 바닥은 들쭉날쭉하다 (숲의 섬 밑과 같은 흙).
  const deep = front.map((q, i) => {
    const t = Math.max(0, Math.min(1, (q.x - L) / W));
    return depth * (0.08 + 0.92 * Math.sin(Math.PI * t) ** 0.8) + (i % 4 === 1 ? 14 * Math.sin(Math.PI * t) : 0) + (r() - 0.5) * 12;
  });
  const mid = L + W / 2;
  const at = (k) => front.map((q, i) => ({ x: mid + (q.x - mid) * (1 - 0.16 * k), y: q.y + deep[i] * k }));
  const band = (a, b) => `${smooth(at(a))}L${smooth(at(b).reverse()).slice(1)}Z`;
  const low = Math.max(...front.map((q) => q.y));

  let s = `<g style="filter:blur(14px)">${path(oval(mid, low + depth + 28, W * 0.32, 15), 'rgb(60 90 100 / .16)')}</g>`;
  s += path(band(0, 1), p.soil[1]) + path(band(0, 0.3), p.soil[0]) + path(band(0.7, 1), p.soil[2]);
  s += stroke(smooth(at(0.46).slice(3, -3)), p.sand, 5, 'opacity=".75"') + stroke(smooth(at(0.64).slice(3, -3)), p.bright, 3, 'opacity=".7"');
  let stones = '';
  let shine = '';
  let specks = '';
  let rootlets = '';
  for (let i = 3; i < front.length - 3; i++) {
    const q = { x: mid + (front[i].x - mid) * 0.9, y: front[i].y };
    for (let k = 0; k < 3; k++) specks += oval(q.x + between(r, -24, 24), q.y + between(r, 0.2, 0.85) * deep[i], 2, 1.5);
    if (r() < 0.42) {
      const sx = q.x + between(r, -16, 16);
      const sy = q.y + between(r, 0.28, 0.78) * deep[i];
      const size = between(r, 5, 11);
      stones += blob(r, sx, sy, size, size * 0.7);
      shine += blob(r, sx - size * 0.2, sy - size * 0.22, size * 0.55, size * 0.32);
    }
    if (r() < 0.12) {
      const y = q.y + 8;
      const len = deep[i] * between(r, 0.7, 1.25);
      rootlets += `M${f(q.x)} ${f(y)}c${f(between(r, -14, 14))} ${f(len * 0.4)} ${f(between(r, -14, 14))} ${f(len * 0.6)} ${f(between(r, -10, 10))} ${f(len)}`;
    }
  }
  s += path(specks, p.sand, 'opacity=".5"') + path(stones, p.stone[0]) + path(shine, p.stoneLight) + stroke(rootlets, p.sand, 1.6, 'opacity=".8"');

  // 윗면
  const rim = smooth(points, true);
  s += stroke(rim, p.grassDark, 10, 'transform="translate(0 6)"') + path(rim, turf, `stroke="${p.grassEdge}" stroke-width="3"`);
  let light = '';
  let dim = '';
  const patches = Math.min(18, Math.round((box.w * box.h) / 90000) + 3);
  for (let i = 0; i < patches; i++) {
    const x = box.x + between(r, 0.18, 0.82) * box.w;
    const y = box.y + between(r, 0.14, 0.7) * (box.h - depth);
    const size = between(r, 46, 110);
    if (i % 3) light += blob(r, x, y, size, size * 0.45, 12, 0.2);
    else dim += blob(r, x, y, size, size * 0.4, 12, 0.2);
  }
  s += `<g style="filter:blur(16px)">${path(light, lit, 'opacity=".75"')}${path(dim, shade, 'opacity=".6"')}</g>`;
  let grain = '';
  let sun = '';
  const marks = Math.min(700, Math.round((box.w * (box.h - depth)) / 2600));
  for (let i = 0; i < marks; i++) {
    const x = box.x + r() * box.w;
    const y = box.y + r() * (box.h - depth);
    if (![[16, 0], [-16, 0], [0, 16], [0, -16]].every(([dx, dy]) => inside(points, x + dx, y + dy))) continue;
    const d = `M${f(x - 3)} ${f(y - 4)}l3 5l3 -6`;
    if (i % 3) grain += d;
    else sun += d;
  }
  s += stroke(grain, shade, 1.4) + stroke(sun, lit, 1.6);

  // 풀 끝: 둘레를 따라 뾰족한 풀. 앞쪽은 절벽으로 늘어지고 뒤쪽은 하늘로 선다.
  let blades = '';
  let back = '';
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const hang = b.x < a.x; // 시계 방향이므로 왼쪽으로 가는 변이 앞쪽
    for (let d = 0; d < len; d += between(r, 7, 12)) {
      const x = a.x + ((b.x - a.x) * d) / len;
      const y = a.y + ((b.y - a.y) * d) / len;
      const h = between(r, 5, hang ? 15 : 9);
      if (hang) blades += `M${f(x - 5)} ${f(y - 2)}q3 ${f(h * 0.5)} ${f(between(r, 3, 6))} ${f(h)}q1 ${f(-h * 0.6)} 5 ${f(-h)}Z`;
      else back += `M${f(x - 3)} ${f(y + 2)}q1 ${f(-h * 0.7)} ${f(between(r, 1, 5))} ${f(-h)}q0 ${f(h * 0.7)} 3 ${f(h)}Z`;
    }
  }
  s += path(back, p.grassEdge) + path(blades, p.grassEdge);

  // 장식 (위에서 아래로 겹친다)
  let tufts = '';
  let tips = '';
  for (const d of decor) {
    const { x, y } = d;
    if (d.type === 'tuft') {
      tufts += `M${f(x - 7)} ${f(y - 6)}Q${f(x - 3)} ${f(y - 3)} ${f(x - 2)} ${f(y + 4)}M${f(x)} ${f(y - 11)}Q${f(x + 1)} ${f(y - 4)} ${f(x)} ${f(y + 4)}M${f(x + 8)} ${f(y - 7)}Q${f(x + 3)} ${f(y - 3)} ${f(x + 2)} ${f(y + 4)}`;
      tips += `M${f(x + 13)} ${f(y - 1)}l-2 6M${f(x - 13)} ${f(y + 1)}l2 5`;
    } else if (d.type === 'flowers') {
      let petals = '';
      let hearts = '';
      let stems = '';
      const count = 3 + Math.floor(r() * 3);
      for (let i = 0; i < count; i++) {
        const fx = x + between(r, -14, 14);
        const fy = y + between(r, -9, 7);
        stems += `M${f(fx)} ${f(fy)}v6`;
        for (let k = 0; k < 5; k++) petals += oval(fx + Math.cos((k / 5) * TAU) * 3, fy + Math.sin((k / 5) * TAU) * 2.4, 2.5, 2.1);
        hearts += oval(fx, fy, 1.6, 1.4);
      }
      const white = r() < 0.3;
      s += stroke(stems, p.grassEdge, 1.4) + path(petals, white ? '#FFFDF2' : flower.mid) + path(hearts, white ? '#E5B331' : flower.accent);
    } else if (d.type === 'stone') {
      s += path(oval(x + 2, y + 5, 13, 4), p.shadow) + path(blob(r, x, y, 11, 7), p.stone[0]) + path(blob(r, x - 2, y - 2.5, 7, 3.4), p.stoneLight);
    } else if (d.type === 'bush') {
      // 크기를 달리하고 곁에 작은 것을 붙여 같은 도장을 찍은 듯 보이지 않게.
      const bush = (bx, by, k) => path(oval(bx + 4 * k, by + 13 * k, 27 * k, 7 * k), p.shadow)
        + path(blob(r, bx - 11 * k, by + 3 * k, 14 * k, 12 * k) + blob(r, bx + 11 * k, by + 4 * k, 15 * k, 11 * k) + blob(r, bx, by - 4 * k, 17 * k, 15 * k), LEAVES[0])
        + path(blob(r, bx - 11 * k, by, 11 * k, 9 * k) + blob(r, bx + 10 * k, by, 11 * k, 8 * k) + blob(r, bx - k, by - 8 * k, 13 * k, 10 * k), LEAVES[1])
        + path(blob(r, bx - 5 * k, by - 11 * k, 8 * k, 6 * k) + blob(r, bx + 9 * k, by - 3 * k, 6 * k, 4 * k), LEAVES[2]);
      const k = between(r, 0.7, 1.1);
      s += bush(x, y, k);
      if (r() < 0.6) s += bush(x + (r() < 0.5 ? -22 : 22) * k, y + 7 * k, k * 0.5);
      if (r() < 0.45) {
        let dots = '';
        for (let i = 0; i < 7; i++) dots += oval(x + between(r, -18, 18) * k, y + between(r, -14, 6) * k, 2.4, 2.2);
        s += path(dots, flower.light);
      }
    } else {
      // 작은 나무: 이 나무 수종의 색
      const k = between(r, 0.85, 1.15);
      const crown = (dx, dy, size) => blob(r, x + dx * k, y + dy * k, size * k, size * 0.9 * k, 12, 0.12);
      s += path(oval(x + 8, y + 14, 30 * k, 8 * k), p.shadow)
        + path(`M${f(x - 4)} ${f(y + 14)}L${f(x - 2)} ${f(y - 22 * k)}H${f(x + 2)}L${f(x + 5)} ${f(y + 14)}Z`, flower.trunk)
        + path(crown(-14, -24, 17) + crown(15, -26, 18) + crown(0, -40, 21), flower.dark)
        + path(crown(-15, -28, 13) + crown(13, -31, 13) + crown(-2, -44, 16), flower.mid)
        + path(crown(-8, -49, 8) + crown(12, -37, 6), flower.light);
    }
  }
  s += stroke(tufts, p.grassEdge, 1.8, 'opacity=".75"') + stroke(tips, p.grassDark, 1.6, 'opacity=".7"');
  return { svg: s, box };
}

/* ───── 하늘: 먼 구름과 구름 바다 (숲과 같은 모양) ───── */
const lobe = (cx, cy, k) => smooth(Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * TAU;
  const m = k * (1 + 0.07 * Math.sin(5 * a + cx));
  return { x: cx + Math.cos(a) * m * 1.6, y: cy + Math.sin(a) * m * 0.72 };
}), true);

// viewBox 0 0 1600 920. sea 가 아니면 먼 구름만.
export function clouds({ seed, scene, sea = true }) {
  const p = PRESETS[sceneKey(scene)];
  const r = rng(seed);
  let s = '';
  for (const [cx, cy, k] of [[250, 150, 1], [1330, 105, 1.2], [1060, 60, 0.6], [470, 66, 0.7]]) {
    let c = '';
    for (let i = 0; i < 6; i++) c += blob(r, cx + (i - 2.5) * 30 * k, cy - Math.sin(((i + 0.5) / 6) * Math.PI) * 16 * k, between(r, 20, 32) * k, between(r, 17, 26) * k, 14, 0.08);
    s += path(c, p.cloud[2], 'opacity=".65"');
  }
  if (!sea) return s;
  for (const [row, [y, color, op]] of [[878, p.cloud[0], 0.85], [906, p.cloud[1], 0.95], [938, p.cloud[2], 1]].entries()) {
    let body = '';
    for (let x = -60 + row * 33; x < 1700; x += between(r, 66, 100)) {
      const rr = between(r, 30, 52);
      const cy = y + between(r, -9, 9);
      body += lobe(x, cy, rr) + lobe(x - rr * 0.55, cy - rr * 0.42, rr * 0.52) + lobe(x + rr * 0.35, cy - rr * 0.5, rr * 0.4);
    }
    s += path(`${body}M-60 ${y + 24}H1660V960H-60Z`, color, `opacity="${op}"`);
  }
  return s;
}

/* ───── 필기장 뒤의 언덕. viewBox 0 0 1600 200, 아래를 붙여 쓴다 ───── */
export function hills({ seed, scene }) {
  const key = sceneKey(scene);
  const [far, mid, near, dark] = HILLS[key];
  const p = PRESETS[key];
  const r = rng(seed);
  const ridge = (base, swing, phase) => Array.from({ length: 11 }, (_, i) => ({ x: i * 168 - 40, y: base + Math.sin(i * 1.7 + phase) * swing + (r() - 0.5) * 12 }));
  const layer = (line, color, extra) => path(`${smooth(line)}L1720 220L-80 220Z`, color, extra);
  const yAt = (line, x) => {
    const i = Math.max(0, Math.min(line.length - 2, Math.floor((x + 40) / 168)));
    return line[i].y + ((line[i + 1].y - line[i].y) * (x - line[i].x)) / 168;
  };
  const grove = (line, count, size) => {
    let under = '';
    let body = '';
    let top = '';
    let trunks = '';
    for (let g = 0; g < count; g++) {
      const gx = ((g + between(r, 0.2, 0.8)) / count) * 1600;
      for (let i = 0; i < 3; i++) {
        const x = gx + (i - 1) * size * 1.5;
        const k = size * (i === 1 ? 1.25 : between(r, 0.7, 0.95));
        const y = yAt(line, x) - k * 1.35;
        trunks += `M${f(x)} ${f(y)}v${f(k * 1.8)}`;
        under += blob(r, x, y, k, k * 1.05);
        body += blob(r, x - k * 0.12, y - k * 0.16, k * 0.84, k * 0.84);
        top += blob(r, x - k * 0.3, y - k * 0.4, k * 0.4, k * 0.36);
      }
    }
    const [deep, leaves, shine] = GROVE[key] || [dark, near, mid];
    return stroke(trunks, p.soil[0], 2.5) + path(under, deep) + path(body, leaves) + path(top, shine);
  };
  const a = ridge(92, 22, r() * TAU);
  const b = ridge(130, 18, r() * TAU);
  const c = ridge(168, 12, r() * TAU);
  let blades = '';
  for (let x = 0; x < 1600; x += between(r, 22, 46)) {
    const y = yAt(c, x) + between(r, 8, 24);
    blades += `M${f(x - 5)} ${f(y - 6)}l4 8M${f(x)} ${f(y - 9)}v11M${f(x + 5)} ${f(y - 6)}l-4 8`;
  }
  return layer(a, far, 'opacity=".85"') + grove(b, 5, 11) + layer(b, mid) + grove(c, 3, 17) + layer(c, near) + stroke(blades, dark, 1.6);
}

// 뿌리 머리줄 아래의 땅: 물결진 풀밭, 흙, 늘어진 잔뿌리. viewBox 0 0 width 40
export function turf(width, seed) {
  const r = rng(seed);
  const p = PRESETS.science;
  const edge = (base, swing, step) => {
    const list = [];
    for (let x = 0; x < width + step; x += step) list.push({ x: Math.min(x, width), y: base + (r() - 0.5) * swing });
    return list;
  };
  const band = (a, b, color) => path(`M${poly(a)}L${poly(b.slice().reverse())}Z`, color);
  const top = edge(12, 7, 64);
  const mid = edge(24, 5, 48);
  const low = edge(36, 5, 36);
  let blades = '';
  let back = '';
  for (let x = 4; x < width; x += between(r, 14, 30)) {
    const i = Math.min(top.length - 2, Math.floor(x / 64));
    const y = top[i].y + ((top[i + 1].y - top[i].y) * (x - top[i].x)) / 64;
    back += `M${f(x - 3)} ${f(y + 2)}q1 -5 ${f(between(r, 1, 5))} ${f(-between(r, 5, 11))}q0 6 3 ${f(between(r, 6, 10))}Z`;
    blades += `M${f(x - 4)} ${f(mid[Math.min(mid.length - 1, Math.round(x / 48))].y - 4)}q2 4 ${f(between(r, 2, 5))} ${f(between(r, 5, 9))}q1 -5 5 -8Z`;
  }
  let stones = '';
  let roots = '';
  for (let x = 30; x < width; x += between(r, 50, 130)) {
    stones += blob(r, x, between(r, 27, 31), between(r, 3, 6), between(r, 2, 3.5));
    if (r() < 0.5) roots += `M${f(x + 20)} 31q${f(between(r, -6, 6))} 4 ${f(between(r, -4, 4))} ${f(between(r, 6, 9))}`;
  }
  return path(back, p.grassEdge) + band(top, low, p.soil[0]) + band(mid, low, p.soil[1]) + band(top, mid, p.grass) + path(blades, p.grassEdge)
    + path(stones, p.stoneLight) + stroke(roots, p.soil[1], 1.5);
}

// 찢은 종이의 윗가장자리. viewBox 0 0 width 10
export function tornEdge(width, seed) {
  const r = rng(seed);
  const points = Array.from({ length: 24 }, (_, i) => ({ x: (i * width) / 23, y: i % 2 ? between(r, 0, 4) : between(r, 4, 8) }));
  return path(`M0 10L${poly(points)}L${f(width)} 10Z`, 'var(--paper)');
}

// 손으로 그은 연필선. viewBox 0 0 width 6
export function pencilRule(width, seed) {
  const r = rng(seed);
  const points = Array.from({ length: 12 }, (_, i) => ({ x: 2 + (i * (width - 4)) / 11, y: 3 + (r() - 0.5) * 2 }));
  return stroke(smooth(points), 'var(--pencil)', 1.2, 'opacity=".5"');
}

/* ───── 역할 표시 (12px) ───── */
const mark = (body) => `<svg viewBox="0 0 12 12" width="12" height="12">${body}</svg>`;
export const GLYPH = {
  homunculus: mark(`<path d="${oval(3.4, 4, 2.9, 2.5)}${oval(8.6, 4, 2.9, 2.5)}${oval(4, 8.4, 2, 1.9)}${oval(8, 8.4, 2, 1.9)}" fill="#6F95A8"/><path d="M6 3V10M6 3L4.6 1M6 3L7.4 1" fill="none" stroke="#2F566B" stroke-width=".9" stroke-linecap="round"/>`),
  minerva: mark('<path d="M7.6 1L11 4.4L8 9L1 11L3 4Z" fill="#6B4A30"/><path d="M1.4 10.6L5.6 6.4" stroke="#FDFDFA" stroke-width=".9"/>' + `<path d="${oval(6, 6, 1, 1)}" fill="#FDFDFA"/>`),
  ingress: mark('<path d="M8.5 3V8.5a2.5 2.5 0 0 1 -5 0V2.8a1.7 1.7 0 0 1 3.4 0V8a.8 .8 0 0 1 -1.6 0V3.4" fill="none" stroke="#6E5F4A" stroke-width="1.1" stroke-linecap="round"/>'),
  akashic: mark(`<path d="${oval(4.6, 6, 3.4, 3.4)}${oval(7.4, 6, 3.4, 3.4)}" fill="none" stroke="#A4543A" stroke-width="1.1"/>`),
};

/* ───── 표본 노트 여백의 작은 식물. viewBox 0 0 64 96, 숫자와 색만 든 문자열 ───── */
export function sprig(seed) {
  const r = rng(seed);
  const line = 'stroke="#6B4A30" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"';
  const bend = (r() - 0.5) * 18;
  const at = (t) => ({ x: 32 + bend * Math.sin(t * Math.PI), y: 94 - t * 82 });
  const top = at(1);
  let s = `<path d="M32 94Q${(32 + bend * 2).toFixed(1)} 53 ${top.x.toFixed(1)} ${top.y.toFixed(1)}" fill="none" ${line}/>`;
  const leaves = 5 + Math.floor(r() * 3);
  for (let i = 0; i < leaves; i++) {
    const p = at(0.18 + (0.82 * i) / leaves);
    const side = i % 2 ? 1 : -1;
    const long = 13 + r() * 8;
    const x = (p.x + side * long).toFixed(1);
    const y = (p.y - long * (0.35 + r() * 0.4)).toFixed(1);
    const [px, py] = [p.x.toFixed(1), p.y.toFixed(1)];
    s += `<path d="M${px} ${py}Q${(p.x + side * long * 0.2).toFixed(1)} ${y} ${x} ${y}Q${(p.x + side * long * 0.8).toFixed(1)} ${(p.y + 2).toFixed(1)} ${px} ${py}Z" fill="rgb(135 160 122 / .25)" ${line}/><path d="M${px} ${py}L${x} ${y}" fill="none" ${line} opacity=".5"/>`;
  }
  return s;
}
