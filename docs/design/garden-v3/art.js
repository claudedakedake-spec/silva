// 그림만 만든다: SVG 문자열과 자리 정보. DOM을 만지지 않고, 사용자 글자를 문자열에 넣지 않는다.
(function () {
  'use strict';

  /* ───── 씨앗, 수학, 모양 ───── */
  const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const R = s => rng(hash(s));
  const P = (u, v) => ({ x: 800 + (u - v) * 840, y: 425 + (u + v - 1) * 290 });

  const f = n => Math.round(n * 10) / 10; // toFixed(1)보다 빠르고 짧다
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const between = (r, a, b) => a + (b - a) * r();
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const pt = (x, y) => ({ x, y });
  const TAU = Math.PI * 2;
  const rad = d => d * Math.PI / 180;

  const mix = (a, b, t) => {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join('');
  };

  // Catmull-Rom → 3차 베지어
  function smooth(p, closed) {
    const n = p.length, at = i => closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)];
    let d = 'M' + f(p[0].x) + ' ' + f(p[0].y);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
      d += 'C' + f(b.x + (c.x - a.x) / 6) + ' ' + f(b.y + (c.y - a.y) / 6) + ' ' +
        f(c.x - (e.x - b.x) / 6) + ' ' + f(c.y - (e.y - b.y) / 6) + ' ' + f(c.x) + ' ' + f(c.y);
    }
    return d + (closed ? 'Z' : '');
  }
  const normals = c => c.map((_, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    return pt(-dy / l, dx / l);
  });
  // 테이퍼 띠: 채운 면 하나
  function ribbon(c, w) {
    const n = normals(c), width = i => typeof w === 'function' ? w(i / (c.length - 1)) : w[i];
    const L = c.map((p, i) => pt(p.x + n[i].x * width(i) / 2, p.y + n[i].y * width(i) / 2));
    const Rr = c.map((p, i) => pt(p.x - n[i].x * width(i) / 2, p.y - n[i].y * width(i) / 2)).reverse();
    return smooth(L) + 'L' + smooth(Rr).slice(1) + 'Z';
  }
  const quad = (a, c, b, t) => pt((1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y);
  const cubic = (a, c, d, b, t) => {
    const s = 1 - t;
    return pt(s * s * s * a.x + 3 * s * s * t * c.x + 3 * s * t * t * d.x + t * t * t * b.x,
      s * s * s * a.y + 3 * s * s * t * c.y + 3 * s * t * t * d.y + t * t * t * b.y);
  };
  const sample = (fn, n) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

  const path = (d, fill, extra) => `<path d="${d}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
  const line = (d, color, w, extra) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"${extra ? ' ' + extra : ''}/>`;
  const oval = (x, y, rx, ry) => `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0Z`;
  // 뾰족한 잎 한 장
  function leaf(x, y, a, len, wid) {
    const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2, nx = -Math.sin(a) * wid, ny = Math.cos(a) * wid;
    // 상대 좌표: 잎이 수만 장이라 문자열 길이가 그리기 시간을 정한다
    return `M${f(x - dx)} ${f(y - dy)}q${f(dx + nx)} ${f(dy + ny)} ${f(dx * 2)} ${f(dy * 2)}q${f(-dx - nx)} ${f(-dy - ny)} ${f(-dx * 2)} ${f(-dy * 2)}z`;
  }
  // 색별로 한 경로에 모으기
  function bucket() {
    const m = new Map();
    return {
      add(color, d) { m.set(color, (m.get(color) || '') + d); },
      out(extra) { let s = ''; for (const [c, d] of m) s += path(d, c, extra); return s; },
      strokes(w, extra) { let s = ''; for (const [c, d] of m) s += line(d, c, w, extra); return s; },
    };
  }
  // 흔들리는 둥근 덩어리 (돌, 덤불)
  function pebble(r, x, y, rx, ry, n, jit) {
    return smooth(Array.from({ length: n }, (_, i) => {
      const a = i / n * TAU, k = 1 + (r() - .5) * 2 * jit;
      return pt(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
    }), true);
  }
  function wave(cx, cy, rr, lobes, phase, r, amp = .1) {
    return smooth(Array.from({ length: 16 }, (_, i) => {
      const a = i / 16 * TAU, k = rr * (1 + amp * Math.sin(lobes * a + phase) + .07 * (r() - .5) * 2);
      return pt(cx + Math.cos(a) * k * 1.08, cy + Math.sin(a) * k * .9);
    }), true);
  }
  function cleft(cx, cy, rr, lobes, sharp, phase) {
    return smooth(Array.from({ length: 36 }, (_, i) => {
      const a = i / 36 * TAU, k = rr * (1 - sharp / 2 + sharp * Math.abs(Math.sin(lobes * a / 2 + phase)) ** .6);
      return pt(cx + Math.cos(a) * k * 1.08, cy + Math.sin(a) * k * .92);
    }), true);
  }

  /* ───── 프리셋, 수종 ───── */
  const PRESETS = {
    science: {
      grass: '#8DBF5E', grassDark: '#6FA247', grassLight: '#B4D97E', grassEdge: '#4F8A3A',
      soil: ['#9A6B45', '#7A5236', '#533826'], sand: '#C9A877', bright: '#B08458', top: '#6B4A30',
      cloud: ['#DCE9E8', '#EEF4F2', '#FFFFFF'], stone: ['#A69C8F', '#8E8478'], stoneLight: '#C9C1B5', stoneDark: '#6D655B',
      light: { x: -1, y: -1 }, shadow: 'rgb(40 60 20 / .22)', rim: null,
    },
    history: {
      grass: '#A3AE5E', grassDark: '#7E8A44', grassLight: '#CBC97A', grassEdge: '#66713A',
      soil: ['#A0673F', '#7D4C30', '#55331F'], sand: '#D1A06A', bright: '#B67E50', top: '#73472C',
      cloud: ['#EBC0A8', '#F6D2B6', '#FBE6CF'], stone: ['#B3A58F', '#9C8F7B', '#8A7D6A', '#A89A83'], stoneLight: '#E2CFA8', stoneDark: '#5E5244',
      light: { x: 1, y: -.3 }, shadow: 'rgb(80 30 20 / .26)', rim: '#FFC98A',
    },
    // 이번에 그리지 않음: math(대칭 길), society(광장), philosophy(안개·징검돌), art(꽃밭), tech(물레방아·나무다리), meadow(풀밭)
  };

  const sp = (dark, mid, light, accent, trunk, shade, flower, fall, shape) => ({ dark, mid, light, accent, trunk, shade, flower, fall, shape });
  const SPECIES = {
    cherry: sp('#C9607F', '#EE9AB4', '#F8C7D6', '#FFF0F5', '#5E3D3A', '#452B29', 'cosmos', '#F6B3C8',
      { aspect: 1.45, stem: .36, ang: [40, 75], ratio: .72, r: .175, lobes: 6, kind: 'wave' }),
    maple: sp('#9E2E28', '#D24A3C', '#EE7D62', '#F4A24C', '#5A3A2A', '#3F281D', 'rose', '#D8573B',
      { aspect: 1.08, stem: .36, ang: [30, 58], ratio: .70, r: .155, lobes: 7, sharp: .24, kind: 'cleft', paired: true }),
    ginkgo: sp('#C08A12', '#E5B331', '#F5D772', '#FFF2B0', '#6B4C30', '#4E3722', 'dandelion', '#EDC23E',
      { aspect: .62, stem: .24, ang: [26, 46], ratio: .55, r: .125, kind: 'fan', tall: true }),
    willow: sp('#1F6E66', '#3AA294', '#7CCDBE', '#CFF1EA', '#5B4636', '#40312A', 'forget', null,
      { aspect: 1.25, stem: .45, ang: [35, 62], ratio: .78, r: .12, kind: 'curtain', weep: true }),
    olive: sp('#5F6E4A', '#8A9A6B', '#B9C49A', '#E1E6C8', '#6E6255', '#4F463C', 'thyme', '#9A9272',
      { aspect: 1.35, stem: .34, ang: [45, 80], ratio: .65, r: .135, kind: 'needle', twist: true }),
    oak: sp('#3D5F33', '#5E8445', '#8DAE5E', '#C9B45A', '#5A4130', '#3E2C20', 'fern', '#9C7A3C',
      { aspect: 1.3, stem: .32, ang: [45, 82], ratio: .75, r: .16, lobes: 9, sharp: .13, kind: 'cleft' }),
    beech: sp('#6E2F2A', '#9C4A3A', '#C9785A', '#E8A27A', '#7B7068', '#5C534C', 'poppy', '#A9623F',
      { aspect: 1.15, stem: .34, ang: [35, 60], ratio: .70, r: .17, lobes: 5, kind: 'wave' }),
    birch: sp('#7FA03E', '#A9C454', '#D3E08A', '#F2F0B8', '#EDE8DD', '#C9C2B4', 'daisy', '#E7CF4E',
      { aspect: .95, stem: .46, ang: [30, 58], ratio: .62, r: .135, kind: 'speck', tall: true }),
  };

  /* ───── 가지 글 ───── */
  function parseBranches(text, stage) {
    const roots = [], stack = [];
    for (const raw of text.split('\n')) {
      if (!raw.trim()) continue;
      const depth = Math.floor(raw.match(/^ */)[0].length / 2);
      let s = raw.trim();
      const later = s[0] === '+'; if (later) s = s.slice(1);
      const bent = s[0] === '~'; if (bent) s = s.slice(1);
      const empty = s.endsWith('?');
      const parent = depth ? stack[depth - 1] : null;
      const hidden = (later && stage !== 'much') || (depth > 0 && (!parent || parent.hidden));
      const node = { title: s, bent, empty, hidden, children: [], path: (parent ? parent.path + '/' : '') + s };
      stack[depth] = node; stack.length = depth + 1;
      if (!hidden) (parent ? parent.children : roots).push(node);
    }
    return roots;
  }
  const count = list => list.reduce((s, n) => s + 1 + count(n.children), 0);

  /* ───── 나무 ───── */
  function clumpShape(c, kind, shape, k, dx, dy) {
    const x = c.x + dx, y = c.y + dy, rr = c.r * k, r = R(c.seed + 'shape');
    const ph = r() * TAU;
    if (kind === 'cleft') return cleft(x, y, rr * 1.04, shape.lobes, shape.sharp, ph);
    if (kind === 'fan') {
      // 부채꼴 여러 장이 겹친 은행 잎 덩어리
      let d = '';
      const n = 4 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const face = c.up + (i - (n - 1) / 2) * .62 + (r() - .5) * .35, half = rad(between(r, 38, 58)), len = rr * between(r, 1, 1.42);
        const ax = x - Math.cos(face) * rr * .5, ay = y - Math.sin(face) * rr * .45;
        const arc = sample(t => {
          const a = face - half + 2 * half * t, w = len * (1 + .08 * Math.sin(t * Math.PI * 6));
          return pt(ax + Math.cos(a) * w, ay + Math.sin(a) * w);
        }, 12);
        d += `M${f(ax)} ${f(ay)}L${smooth(arc).slice(1)}Z`;
      }
      return d;
    }
    return wave(x, y, rr, shape.lobes || 5, ph, r);
  }

  function growTree(o) {
    const S = SPECIES[o.species], shape = S.shape, N = count(o.nodes);
    const seed = o.garden + o.title, rt = R(seed), light = o.light;
    const ll = Math.hypot(light.x, light.y), lx = light.x / ll, ly = light.y / ll;
    const lit = o.rim ? mix(S.light, o.rim, .35) : S.light;
    const lean = (rt() * 2 - 1) * 8, bendSeed = rt() * 2 - 1, quirk = rt() < .35, aspectK = between(rt, .88, 1.12);
    const H = o.H || Math.min(215, 30 + 30 * Math.sqrt(N)), Wc = H * shape.aspect * aspectK;
    let svg = '';

    if (N === 0) return seedling(o, S, rt);
    if (N <= 2) return sprout(o, S, rt, N);

    const wb = (2.5 + 1.6 * Math.sqrt(N)) * (o.gnarl ? 1.7 : 1) * (H > 150 ? 1.15 : 1), wt = wb * (shape.tall ? .38 : .55);
    const topFrac = shape.tall ? .88 : shape.stem + (1 - shape.stem) * .55;
    const leanDeg = (o.species === 'willow' && quirk) ? Math.sign(lean || 1) * 12 : lean;
    const top = pt(Math.tan(rad(leanDeg)) * H * topFrac, -H * topFrac);
    const bend = bendSeed * H * (o.gnarl ? .13 : shape.twist ? .11 : .06);
    const mid = pt(top.x / 2 + bend, top.y / 2);
    const trunkAt = t => {
      const p = quad(pt(0, 0), mid, top, t);
      if (shape.twist || o.gnarl) p.x += Math.sin(t * Math.PI * 2.4) * wb * .35;
      return p;
    };
    const trunkW = t => lerp(wb, wt, t) * (t < .1 ? 1 + (N >= 12 ? .75 : .35) * (1 - t / .1) ** 2 : 1);

    const wood = [], clumps = [], buds = [], strays = [];
    const maxDesc = Math.max(1, ...o.nodes.map(n => count(n.children)));
    const markers = bucket();

    function addClump(x, y, r, seedKey, up, extra) { clumps.push(Object.assign({ x, y, r, seed: seedKey, up }, extra)); }

    function grow(node, depth, base, dirAngle, len, parentW) {
      // 방향: 0 = 곧게 위, 라디안, 화면 좌표
      const r = R(o.title + '/' + node.path), key = o.title + '/' + node.path;
      const desc = count(node.children);
      const w = clamp(wt * Math.sqrt((desc + 1) / (N + 1)) * 1.9, 1.3, parentW * .85);
      const dir = a => pt(Math.sin(a), -Math.cos(a));
      const side = Math.sign(Math.sin(dirAngle)) || 1;
      const clumpR = shape.r * H * between(r, .85, 1.15) * [1, .84, .72, .64][Math.min(depth - 1, 3)] * (N < 12 ? 1.2 : 1);

      if (node.empty && !node.children.length) {
        const d = dir(dirAngle), end = pt(base.x + d.x * len * .8, base.y + d.y * len * .8 - 2);
        const c = pt((base.x + end.x) / 2, (base.y + end.y) / 2 - len * .12);
        wood.push({ d: ribbon(sample(t => quad(base, c, end, t), 7), t => lerp(2.2, 1, t)), tag: true });
        buds.push(end);
        return;
      }
      if (node.bent) {
        const a2 = dirAngle + side * rad(30), d1 = dir(a2), d2 = dir(a2 + side * rad(50));
        const m = pt(base.x + d1.x * len * .5 + side * len * .2, base.y + d1.y * len * .5);
        const end = pt(m.x + d2.x * len * .45, m.y + d2.y * len * .45 + len * .12);
        wood.push({ d: ribbon([base, pt((base.x + m.x) / 2, (base.y + m.y) / 2 - 1), m], [w, w * .85, w * .7]) + ribbon([m, pt((m.x + end.x) / 2 + 1, (m.y + end.y) / 2), end], [w * .7, w * .5, 1]), tag: true });
        const n = 3 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) strays.push(leaf(end.x + (r() - .5) * 14, end.y + (r() - .3) * 12, Math.PI / 2 + (r() - .5) * 1.6, 9, 3));
        node.children.forEach(ch => grow(ch, depth + 1, m, a2 - side * rad(40), len * shape.ratio, w));
        return;
      }
      if (depth >= 4) {
        const d = dir(dirAngle);
        addClump(base.x + d.x * len * .5, base.y + d.y * len * .5, clumpR, key, -Math.PI / 2 + dirAngle);
        markers.add(S.dark, leaf(base.x + d.x * len * .5, base.y + d.y * len * .5, dirAngle, 7, 2.5));
        return;
      }

      const d = dir(dirAngle);
      let at, end = pt(base.x + d.x * len, base.y + d.y * len);
      const long = quirk && o.species === 'cherry' && node === o.nodes[0];
      if (long) end = pt(base.x + d.x * len * 1.4, base.y + d.y * len * .7 + len * .25);
      if (shape.weep) {
        const c1 = pt(base.x + d.x * len * .45, base.y + d.y * len * .6 - len * .3);
        end = pt(base.x + d.x * len * 1.05, base.y + d.y * len * .55);
        const c2 = pt(end.x - d.x * len * .15, end.y - len * .3);
        at = t => cubic(base, c1, c2, end, t);
      } else {
        // 위쪽 법선으로 휜다
        let nx = -(end.y - base.y), ny = end.x - base.x; const l = Math.hypot(nx, ny) || 1;
        nx /= l; ny /= l; if (ny > 0) { nx = -nx; ny = -ny; }
        const k = (long ? .35 : .22 * (r() - .3)) * len * (shape.twist ? 1.8 : 1);
        const c = pt((base.x + end.x) / 2 + nx * k, (base.y + end.y) / 2 + ny * k);
        at = t => quad(base, c, end, t);
      }
      const pts = sample(at, 9);
      if (shape.twist) { const nm = normals(pts); pts.forEach((p, i) => { const k = Math.sin(i / 9 * Math.PI * 3) * w * .45; p.x += nm[i].x * k; p.y += nm[i].y * k; }); }
      wood.push({ d: ribbon(pts, t => lerp(w, Math.max(1, w * .45), t)), tag: true });

      const up = -Math.PI / 2 + clamp(Math.atan2(end.x - at(.7).x, -(end.y - at(.7).y)), -1.2, 1.2);
      addClump(end.x, end.y - clumpR * .15, clumpR * (node.children.length ? .95 : 1.12), key, up, { tip: true });
      if (N >= 4) {
        const t = between(r, .55, .8), p = at(t);
        addClump(p.x + (r() - .5) * clumpR, p.y - clumpR * between(r, .2, .6), clumpR * (node.children.length ? .62 : .8), key + 'b', up);
      }
      node.children.forEach((ch, i) => {
        const cr = R(o.title + '/' + ch.path + 'at');
        const t = .45 + .5 * ((i * .618 + .3 + cr() * .1) % 1), p = at(t), q = at(Math.min(1, t + .05)), p0 = at(t - .05);
        const pa = Math.atan2(q.x - p0.x, -(q.y - p0.y));
        const sgn = i % 2 ? 1 : -1;
        const ang = clamp(pa + sgn * rad(between(cr, 28, 48)), -2.2, 2.2);
        grow(ch, depth + 1, p, ang, len * shape.ratio * between(cr, .85, 1.12), w);
      });
    }

    o.nodes.forEach((node, i) => {
      const r = R(o.title + '/' + node.path + 'top');
      const slot = shape.paired ? Math.floor(i / 2) : i;
      const u = (slot * .618 + .12) % 1;           // 번호가 늘어도 기존 가지의 자리는 그대로
      const t = shape.tall ? .28 + .66 * u : clamp((shape.stem + (1 - shape.stem) * u * .9) / topFrac, .45, .97);
      const side = (i % 2 ? 1 : -1) * (hash(seed) & 1 ? 1 : -1);
      const tn = clamp(shape.tall ? u : t, 0, 1);
      const ang = rad(lerp(shape.ang[0], shape.ang[1], r()) * (1.15 - .4 * tn)) * side;
      const desc = count(node.children);
      let L = H * (1 - shape.stem) * shape.ratio * (.75 + .25 * Math.sqrt(desc + 1) / Math.sqrt(maxDesc + 1)) * between(r, .85, 1.15) * Math.sqrt(shape.aspect) * aspectK;
      if (shape.tall) L *= 1.08 - .6 * u;
      grow(node, 1, trunkAt(t), ang, L, trunkW(t));
    });

    // 꼭대기 잎과 속 덩어리
    const topR = shape.r * H * (N < 12 ? 1.15 : 1);
    addClump(top.x, top.y - topR * .55, topR * 1.05, seed + 'leader', -Math.PI / 2, { tip: true });
    if (shape.tall) addClump(top.x + (rt() - .5) * topR * .5, top.y - topR * 1.5, topR * .66, seed + 'spire', -Math.PI / 2);
    if (o.gnarl) for (const [x, y, k] of [[0, .9, 1.2], [-.14, .84, 1], [.15, .85, 1.05]]) addClump(top.x + x * H, -y * H, shape.r * H * k, seed + 'fill' + x, -Math.PI / 2);
    const inner = [];
    if (N >= 6 && !shape.weep) {
      const ir = R(seed + 'inner');
      for (let i = 0; i < Math.round(N / 4); i++) {
        const y = shape.tall ? -H * between(ir, .45, .86) : -H * between(ir, .6, .88);
        const spread = Wc * (shape.tall ? .16 : .26);
        inner.push({ x: top.x * (-y / (H * topFrac)) + (ir() - .5) * spread * 2, y, r: shape.r * H * 1.05, seed: seed + 'in' + i, up: -Math.PI / 2 });
      }
    }
    if (quirk && o.species === 'maple') { const s = Math.sign(lean || 1) * H * .12; clumps.forEach(c => { if (c.x * s > 0) { c.x += s * .5; c.r *= 1.12; } else c.r *= .9; }); }

    const ys = clumps.map(c => c.y), crownY = ys.reduce((a, b) => a + b, 0) / ys.length;
    const sorted = [...clumps].sort((a, b) => a.y - b.y);
    const kind = shape.kind;
    const lr = R(seed + 'dabs');

    /* 드러난 뿌리 */
    if (N >= 20) {
      const rr = R(seed + 'roots'), n = o.gnarl ? 6 : 3 + Math.floor(rr() * 3);
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, len = wb * between(rr, 1.3, 2.6);
        const a = pt(s * wb * .2, -wb * .5), b = pt(s * (wb * .5 + len), between(rr, 0, 6));
        svg += path(ribbon(sample(t => quad(a, pt(s * wb * .8, 1), b, t), 8), t => lerp(wb * .42, .8, t)), i % 2 ? S.shade : S.trunk);
      }
    }

    /* 뒤 겹 (짙음) */
    const dx = -lx, dy = -ly;
    let back = '';
    const backLeaves = bucket();
    if (kind === 'curtain') {
      clumps.forEach(c => { back += wave(c.x + dx * c.r * .1, c.y - c.r * .1, c.r * 1.0, 5, 1, R(c.seed + 'w'), .14); curtain(backLeaves, c, S.dark, 8, 1.1, 'back'); });
    } else if (kind === 'needle') {
      clumps.forEach(c => { back += wave(c.x + dx * c.r * .15, c.y + c.r * .1, c.r * .88, 7, 2, R(c.seed + 'w'), .16); scatter(backLeaves, c, S.dark, 22, 1.2, 11, 3.4, 'back'); });
    } else {
      clumps.forEach(c => { back += clumpShape(c, kind, shape, 1.06, dx * c.r * .08, dy * c.r * .08 + c.r * .1); });
    }
    let innerMid = '';
    inner.forEach(c => {
      back += clumpShape(c, kind === 'speck' || kind === 'needle' ? 'wave' : kind, shape, 1, 0, c.r * .2);
      innerMid += clumpShape(c, kind === 'speck' || kind === 'needle' ? 'wave' : kind, shape, .72, lx * c.r * .12, 0);
    });
    const backOpacity = kind === 'speck' ? ' opacity=".7"' : kind === 'needle' ? ' opacity=".82"' : '';
    svg += `<path d="${back}" fill="${S.dark}"${backOpacity}/>` + backLeaves.out();
    if (innerMid) svg += path(innerMid, mix(S.dark, S.mid, .55), 'opacity=".75"');

    /* 줄기와 가지 */
    const trunkPts = sample(trunkAt, 14);
    let trunkD = ribbon(trunkPts, trunkW);
    const extra = [];
    if (o.species === 'birch' && N >= 10) extra.push([-1, .72], [1, .6]);
    else if ((o.species === 'ginkgo' || o.species === 'beech' || o.species === 'olive') && quirk) extra.push([bendSeed > 0 ? -1 : 1, .75]);
    let extraD = '';
    const extraTops = [];
    extra.forEach(([s, k], i) => {
      const from = o.species === 'beech' ? trunkAt(.22) : pt(s * wb * .35, 0);
      const to = pt(from.x + s * H * (.13 + i * .04), -H * k * topFrac);
      const c = pt(from.x + s * H * .12, lerp(from.y, to.y, .45));
      extraD += ribbon(sample(t => quad(from, c, to, t), 12), t => lerp(wb * .6, wt * .5, t));
      extraTops.push({ x: to.x, y: to.y - topR * .2, r: topR * .8, seed: seed + 'extra' + i, up: -Math.PI / 2 });
    });
    if (extraD) svg += path(extraD, S.trunk);
    svg += path(trunkD, S.trunk);
    // 그늘 반쪽
    const nm = normals(trunkPts), sgn = (nm[7].x * lx + nm[7].y * ly) > 0 ? -1 : 1;
    svg += path(ribbon(trunkPts.map((p, i) => pt(p.x + nm[i].x * sgn * trunkW(i / 14) * .24, p.y + nm[i].y * sgn * trunkW(i / 14) * .24)), t => trunkW(t) * .46), S.shade, 'opacity=".85"');
    for (const w of wood) svg += `<path class="b" d="${w.d}" fill="${S.trunk}"/>`;
    svg += markers.out('class="b4"');
    if (o.rim) svg += path(ribbon(trunkPts.map((p, i) => pt(p.x + trunkW(i / 14) * .38, p.y)), t => trunkW(t) * .16), o.rim, 'opacity=".6"');

    /* 껍질 */
    if (N >= 12) {
      const br = R(seed + 'bark');
      let marks = '';
      if (o.species === 'cherry' || o.species === 'birch') {
        for (let i = 0; i < (o.species === 'birch' ? 14 : 11); i++) {
          const t = br() * .8 + .06, p = trunkAt(t), w = trunkW(t), x = p.x + (br() - .5) * w * .6, len = w * between(br, .25, .6);
          marks += leaf(x, p.y, (br() - .5) * .25, len, o.species === 'birch' ? 2.4 : 1.4);
        }
        svg += path(marks, o.species === 'birch' ? '#3A332C' : '#8A6A64');
      } else if (o.species !== 'beech') {
        for (let i = 0; i < 6; i++) {
          const off = (br() - .5) * .6, t0 = br() * .45, t1 = t0 + between(br, .2, .45);
          const pts = sample(k => {
            const t = lerp(t0, t1, k), p = trunkAt(t);
            return pt(p.x + trunkW(t) * (off + (shape.twist ? Math.sin(k * 6 + i) * .18 : (br() - .5) * .08)), p.y);
          }, 6);
          marks += smooth(pts);
        }
        svg += line(marks, S.shade, 1.2);
      }
      if ((o.species === 'oak' && quirk) || o.gnarl) { const p = trunkAt(.3); svg += path(oval(p.x + wb * .06, p.y, wb * .16, wb * .27), '#241A12') + line(`M${f(p.x - wb * .16)} ${f(p.y + 3)}q${f(wb * .22)} ${f(wb * .4)} ${f(wb * .44)} 0`, S.trunk, 1.5); }
      if (o.gnarl || N >= 20) {
        const moss = bucket();
        for (let i = 0; i < (o.gnarl ? 46 : 14); i++) { const t = br() * .4, p = trunkAt(t); moss.add(br() < .5 ? '#7E8F4A' : '#98A85C', oval(p.x - lx * trunkW(t) * .28 + (br() - .5) * 5, p.y + (br() - .5) * 8, between(br, 1.2, 3), between(br, 1, 2))); }
        svg += moss.out('opacity=".9"');
      }
    }

    const all = clumps.concat(extraTops);

    /* 가운데 겹 (중간) */
    if (kind === 'curtain') {
      let body = '';
      const strands = bucket();
      all.forEach(c => { body += wave(c.x, c.y - c.r * .22, c.r * .78, 5, 3, R(c.seed + 'm'), .16); curtain(strands, c, S.mid, 9, 1, 'mid'); });
      svg += path(body, S.mid) + strands.out();
    } else if (kind === 'needle') {
      let body = '';
      const lv = bucket();
      all.forEach(c => { body += wave(c.x, c.y - c.r * .08, c.r * .6, 6, 4, R(c.seed + 'm'), .2); scatter(lv, c, S.mid, 30, 1.05, 10, 3.1, 'mid'); scatter(lv, c, S.accent, 5, .95, 8, 2.4, 'silver'); });
      svg += path(body, S.mid, 'opacity=".72"') + lv.out();
    } else if (kind === 'speck') {
      let body = '';
      const lv = bucket();
      all.forEach(c => { body += wave(c.x, c.y, c.r * .82, 5, 4, R(c.seed + 'm'), .2); const r = R(c.seed + 'sp');
        for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * c.r * 1.25, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * .95;
          const up = (x - c.x) * lx + (y - c.y) * ly; lv.add(up > c.r * .3 ? lit : up < -c.r * .35 ? S.dark : S.mid, leaf(x, y, Math.PI / 2 + (r() - .5) * 1.4, between(r, 5, 8), 3)); } });
      svg += path(body, S.mid, 'opacity=".6"') + lv.out();
    } else {
      // 덩어리마다 한 장씩 쌓아야 겹이 읽힌다
      sorted.concat(extraTops).forEach(c => {
        const tone = o.species === 'maple' ? ['#D24A3C', '#C03C32', '#DC5640'][hash(c.seed) % 3] : S.mid;
        svg += path(clumpShape(c, kind, shape, .98, -dx * c.r * .02, 0), mix(tone, S.dark, .42));
        svg += path(clumpShape(c, kind, shape, .88, lx * c.r * .12, ly * c.r * .12 - c.r * .05), tone);
      });
    }

    /* 빛 겹 */
    const high = all.filter(c => c.y < crownY + H * .06);
    if (kind === 'curtain') {
      let body = '';
      const strands = bucket();
      high.forEach(c => body += wave(c.x + lx * c.r * .22, c.y - c.r * .45, c.r * .48, 5, 2, R(c.seed + 'l'), .18));
      all.forEach(c => curtain(strands, c, c.y < crownY ? lit : mix(S.mid, lit, .5), 5, .82, 'light'));
      svg += path(body, lit) + strands.out();
    } else {
      let body = '';
      high.forEach(c => { if (kind !== 'speck' && kind !== 'needle') body += clumpShape(c, kind, shape, .56, lx * c.r * .3, ly * c.r * .3 - c.r * .08); else if (kind === 'needle') body += wave(c.x + lx * c.r * .3, c.y - c.r * .3, c.r * .42, 6, 1, R(c.seed + 'l'), .2); });
      if (body) svg += path(body, lit, kind === 'needle' ? 'opacity=".55"' : 'opacity=".92"');
    }

    /* 잎 결과 가장자리 잎 */
    const dabs = bucket();
    const size = clamp(H / 160, .65, 1.25);
    all.forEach(c => {
      if (kind === 'curtain') return;
      const n = Math.round(clamp(c.r * .75, 8, 24));
      for (let i = 0; i < n; i++) {
        const a = lr() * TAU, d = Math.sqrt(lr()) * c.r * .9, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * .85;
        const up = (x - c.x) * lx + (y - c.y) * ly;
        const col = up > 0 ? (lr() < .7 ? mix(lit, S.mid, o.rim ? .3 : 0) : mix(lit, S.accent, .5)) : (lr() < .6 ? mix(S.mid, S.dark, .7) : S.mid);
        dabs.add(col, leaf(x, y, lr() * TAU, between(lr, 6, 10) * size, between(lr, 2.2, 3.4) * size));
      }
      const m = Math.round(between(lr, 13, 19));
      for (let i = 0; i < m; i++) {
        const a = (i + lr() * .6) / m * TAU, d = c.r * between(lr, .92, 1.12);
        const x = c.x + Math.cos(a) * d * 1.06, y = c.y + Math.sin(a) * d * .92;
        const toward = Math.cos(a) * lx + Math.sin(a) * ly;
        const col = toward > .6 ? (o.rim ? mix(o.rim, S.light, .4) : lit) : toward > .2 ? lit : toward < -.2 ? S.dark : S.mid;
        dabs.add(col, leaf(x, y, a + (lr() - .5) * 1.1, between(lr, 7, 11) * size, between(lr, 2.4, 3.6) * size));
      }
    });
    svg += dabs.out();

    /* 강조 */
    const acc = bucket(), ar = R(seed + 'accent');
    if (o.species === 'cherry') {
      const n = clamp(Math.round(N * 1.5), 10, 34);
      for (let i = 0; i < n; i++) {
        const c = pick(ar, all), x = c.x + (ar() - .5) * c.r * 1.7, y = c.y + (ar() - .65) * c.r * 1.4, s = between(ar, 1.7, 2.7) * size;
        for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + i; acc.add(S.accent, oval(x + Math.cos(a) * s, y + Math.sin(a) * s, s * .78, s * .78)); }
        acc.add('#D9607F', oval(x, y, s * .55, s * .55));
      }
    } else if (o.species === 'maple') {
      const n = 1 + (N > 8 ? 1 : 0);
      for (let i = 0; i < n; i++) { const c = sorted[Math.floor(ar() * Math.ceil(sorted.length / 2))]; acc.add(S.accent, cleft(c.x + lx * c.r * .3, c.y - c.r * .25, c.r * .52, 7, .34, ar() * TAU)); }
      for (let i = 0; i < Math.min(40, N * 2); i++) { const c = pick(ar, all); acc.add(ar() < .5 ? '#F4A24C' : '#EE7D62', cleft(c.x + (ar() - .5) * c.r * 1.8, c.y + (ar() - .5) * c.r * 1.5, 4 * size, 5, .7, ar())); }
    } else if (o.species === 'ginkgo') {
      for (let i = 0; i < Math.min(70, 12 + N * 3); i++) { const c = pick(ar, all), x = c.x + (ar() - .5) * c.r * 1.6, y = c.y + (ar() - .6) * c.r * 1.5, s = between(ar, 4, 6.5) * size;
        acc.add(ar() < .6 ? S.accent : '#F9E38E', `M${f(x)} ${f(y + s * .5)}L${f(x - s * .75)} ${f(y - s * .3)}Q${f(x)} ${f(y - s * .9)} ${f(x + s * .75)} ${f(y - s * .3)}Z`); }
    } else if (kind !== 'curtain') {
      sorted.slice(0, 3).forEach(c => acc.add(S.accent, wave(c.x + lx * c.r * .3, c.y - c.r * .35, c.r * .26, 5, 0, ar, .2)));
      for (let i = 0; i < Math.min(50, N * 2); i++) { const c = pick(ar, high.length ? high : all); acc.add(o.species === 'oak' && ar() < .35 ? '#C9B45A' : S.accent, leaf(c.x + (ar() - .3) * c.r * 1.3 * Math.sign(lx), c.y - ar() * c.r * .9, ar() * TAU, 5 * size, 2 * size)); }
    } else {
      for (let i = 0; i < Math.min(60, 14 + N * 2); i++) { const c = pick(ar, all); acc.add(S.accent, leaf(c.x + (ar() - .5) * c.r * 2, c.y + ar() * c.r * 1.9 - c.r * .5, Math.PI / 2 + (ar() - .5) * .5, 6, 1.8)); }
    }
    svg += acc.out('opacity=".92"');

    /* 봉오리와 어긋난 가지 잎 */
    let budD = '', budBase = '';
    buds.forEach(p => {
      budD += `M${f(p.x)} ${f(p.y - 6)}C${f(p.x + 3.5)} ${f(p.y - 2)} ${f(p.x + 3)} ${f(p.y + 2)} ${f(p.x)} ${f(p.y + 2)}C${f(p.x - 3)} ${f(p.y + 2)} ${f(p.x - 3.5)} ${f(p.y - 2)} ${f(p.x)} ${f(p.y - 6)}Z`;
      budBase += oval(p.x, p.y + 1, 2.2, 1.5);
    });
    if (budD) svg += path(budD, '#A8D08D', 'stroke="#4F7A3A" stroke-width=".8"') + path(budBase, '#4F7A3A');
    if (strays.length) svg += path(strays.join(''), mix(S.mid, '#9A9A8A', .4));

    const xs = all.map(c => [c.x - c.r, c.x + c.r]).flat();
    const top_ = Math.min(...all.map(c => c.y - c.r));
    return { svg, N, W: Wc, H, hitW: Math.max(...xs) - Math.min(...xs), hitTop: top_, base: wb };

    // 늘어진 가닥: 잔줄기 + 좁은 잎
    function curtain(b, c, color, n, k, salt) {
      const r = R(c.seed + salt);
      for (let i = 0; i < n; i++) {
        const sx = c.x + (r() - .5) * c.r * 2.1, sy = c.y - c.r * between(r, -.1, .55);
        const len = Math.min(c.r * between(r, 1.7, 3.3) * k, -sy - 6);
        if (len < 8) continue;
        const sway = (sx - c.x) * .28 + (r() - .5) * 6;
        const a = pt(sx, sy), m = pt(sx + sway * 1.1, sy + len * .35), e = pt(sx + sway * .7, sy + len);
        b.add(color, ribbon([a, quad(a, m, e, .5), e], [1.6, 1.1, .4]));
        const steps = Math.floor(len / 6);
        for (let j = 0; j <= steps; j++) {
          const p = quad(a, m, e, j / (steps || 1)), s = j % 2 ? 1 : -1;
          b.add(color, leaf(p.x + s * 2.4, p.y + 2, Math.PI / 2 - s * between(r, .35, .7), between(r, 7, 10), 2.2));
        }
      }
    }
    function scatter(b, c, color, n, spread, len, wid, salt) {
      const r = R(c.seed + salt);
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * c.r * spread;
        b.add(color, leaf(c.x + Math.cos(a) * d * 1.15, c.y + Math.sin(a) * d * .85, a * .4 + (r() - .5) * 2, between(r, len * .8, len * 1.15), wid));
      }
    }
  }

  function seedling(o, S, r) {
    let svg = path(oval(0, -1, 15, 6), '#7A5A3C') + path('M-11 -2Q0 -11 11 -2Q0 1 -11 -2Z', '#A07C57') +
      line('M-5 -3l3 -2 2 2 4 -2', '#4E3722', 1) + line('M0 -6q-2 -7 1 -13', '#5E9A3A', 2) +
      path(leaf(5, -20, -.5, 10, 4), '#7DB356') + path(leaf(-2.5, -18, 3.6, 8, 3), S.mid);
    for (let i = 0; i < 5; i++) svg += path(pebble(r, (r() - .5) * 38, between(r, -2, 5), between(r, 2, 3.6), between(r, 1.6, 2.6), 7, .2), i % 2 ? o.stone[0] : o.stone[1]);
    return { svg, N: 0, W: 40, H: 26, hitW: 36, hitTop: -26, base: 4 };
  }

  function sprout(o, S, r, N) {
    const h = 18 + 8 * N, bx = (r() - .5) * 12, top = pt(bx * .4, -h);
    const stem = sample(t => quad(pt(0, 0), pt(bx, -h * .5), top, t), 8);
    let svg = path(oval(0, 0, 13, 4.5), '#7A5A3C') + path(ribbon(stem, t => lerp(4.4, 1.8, t)), '#5E9A3A');
    const young = mix(S.mid, '#7DB356', .35);
    const blade = (p, ang, s) => {
      const d = `M0 0C2 -9 14 -11 18 -4C15 4 5 5 0 0Z`;
      return `<g transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(ang)}) scale(${f(s)})">${path(d, young)}${path('M7 -3C11 -7 15 -6 18 -3C14 -3 11 -3 7 -3Z', S.light)}${line('M1 0Q8 -3 15 -3', S.dark, .7)}</g>`;
    };
    svg += blade(top, -18, 1 + N * .12) + blade(top, -158, .9 + N * .1);
    if (N === 2) { const p = stem[4]; svg += blade(p, 4, .85) + blade(p, 184, .8); }
    // 가지 하나 = 표식 하나
    for (let i = 0; i < N; i++) svg += `<path class="b" d="${oval(stem[i ? 4 : 8].x, stem[i ? 4 : 8].y, 2.2, 2.2)}" fill="${S.dark}"/>`;
    return { svg, N, W: 40, H: h + 8, hitW: 40, hitTop: -h - 12, base: 4 };
  }

  /* ───── 풀꽃 ───── */
  function flower(kind, r, x, y) {
    const stem = (h, c = '#5E8A3A') => line(`M${f(x)} ${f(y)}q${f((r() - .5) * 4)} ${f(-h / 2)} 0 ${f(-h)}`, c, 1.2);
    const ring = (cx, cy, n, d, rx, ry, color) => {
      let s = '';
      for (let i = 0; i < n; i++) { const a = i / n * TAU; s += leaf(cx + Math.cos(a) * d, cy + Math.sin(a) * d * .75, Math.atan2(Math.sin(a) * .75, Math.cos(a)), rx * 2, ry * 1.6); }
      return path(s, color);
    };
    if (kind === 'cosmos') {
      const h = between(r, 8, 14), c = r() < .3 ? '#F8C7D6' : '#F29BB8';
      return stem(h) + ring(x, y - h, 6, 2.8, 2.8, 2, c) + path(oval(x, y - h, 1.4, 1.2), '#F7D36B');
    }
    if (kind === 'rose') {
      const h = between(r, 8, 13);
      return stem(h) + path(leaf(x - 3, y - h * .4, 3.5, 7, 3) + leaf(x + 3, y - h * .55, -.4, 7, 3), '#4F8A3A') +
        path(oval(x, y - h, 3.8, 3.4), '#C8323A') + line(`M${f(x - 1.5)} ${f(y - h)}a1.6 1.5 0 1 1 2 1.4a2.8 2.5 0 0 1 -4 -1.8`, '#8E1F28', .8);
    }
    if (kind === 'dandelion') {
      const base = path(leaf(x - 5, y - 1, 3.3, 10, 2.6) + leaf(x + 5, y - 1, -.2, 10, 2.6) + leaf(x - 2, y - 3, 4.2, 8, 2.2) + leaf(x + 2, y - 3, 5.2, 8, 2.2), '#5E8A3A');
      const h = between(r, 8, 13);
      if (r() < .3) {
        let rays = '';
        for (let i = 0; i < 8; i++) rays += `M${f(x)} ${f(y - h)}l${f(Math.cos(i / 8 * TAU) * 5)} ${f(Math.sin(i / 8 * TAU) * 5)}`;
        return base + stem(h) + path(oval(x, y - h, 4.4, 4.4), '#FFFFFF', 'opacity=".85"') + line(rays, '#FFFFFF', .7);
      }
      return base + stem(h) + ring(x, y - h, 8, 2.4, 2.4, 1.2, '#F4C430') + path(oval(x, y - h, 1.5, 1.2), '#E09B1E');
    }
    if (kind === 'forget') {
      let blue = '', eye = '';
      for (let i = 0; i < 6; i++) {
        const cx = x + (r() - .5) * 12, cy = y - between(r, 3, 10);
        for (let k = 0; k < 5; k++) blue += oval(cx + Math.cos(k / 5 * TAU) * 1.6, cy + Math.sin(k / 5 * TAU) * 1.6, 1.35, 1.35);
        eye += oval(cx, cy, .8, .8);
      }
      return path(leaf(x - 3, y - 2, 4, 9, 3) + leaf(x + 3, y - 2, 5.4, 9, 3), '#4F8A3A') + path(blue, '#5B8FD6') + path(eye, '#F7D36B');
    }
    if (kind === 'thyme') {
      let dots = '';
      for (let i = 0; i < 7; i++) dots += oval(x + (r() - .5) * 15, y - between(r, 2, 8), 1.3, 1.3);
      return path(pebble(r, x, y - 3, 10, 5, 9, .22), '#7C8A5A') + path(dots, '#9E86B8');
    }
    if (kind === 'fern') {
      let stems = '', pin = '';
      const n = 3 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const a = pt(x, y), e = pt(x + (i - (n - 1) / 2) * 7, y - between(r, 6, 13)), c = pt(x + (e.x - x) * .25, e.y - 7);
        stems += `M${f(a.x)} ${f(a.y)}Q${f(c.x)} ${f(c.y)} ${f(e.x)} ${f(e.y)}`;
        for (let k = 1; k < 6; k++) { const p = quad(a, c, e, k / 6), s = 4.2 - k * .5; pin += leaf(p.x - s * .6, p.y, .5, s * 1.5, 1.2) + leaf(p.x + s * .6, p.y, -.5, s * 1.5, 1.2); }
      }
      return line(stems, '#3D6A2E', 1) + path(pin, '#4F7A3A');
    }
    if (kind === 'poppy') {
      const h = between(r, 8, 14);
      return stem(h) + ring(x, y - h, 4, 2.4, 3.6, 3.2, '#D9482B') + path(oval(x, y - h, 1.5, 1.3), '#2B1E1E');
    }
    let s = '';
    for (let i = 0; i < 3; i++) {
      const cx = x + (i - 1) * between(r, 4, 6), h = between(r, 5, 11);
      s += line(`M${f(cx)} ${f(y)}v${f(-h)}`, '#5E8A3A', 1) + ring(cx, y - h, 8, 2, 2, 1, '#FFFFFF') + path(oval(cx, y - h, 1.2, 1), '#F2C14E');
    }
    return s;
  }

  /* ───── 돌 ───── */
  function stoneBlock(r, p, x, y, tx, ty, w, h, face) {
    // 담 방향 (tx,ty) × 위 방향의 평행사변형을 둥글게
    const j = () => (r() - .5) * 2.4;
    const at = (a, up) => pt(x + tx * a + j() * .6, y + ty * a - up + j() * .6);
    const pts = [at(0, h * .12), at(w * .08, h * .92), at(w * .5, h * 1.02), at(w * .92, h * .9), at(w, h * .2), at(w * .5, 0)];
    return path(smooth(pts, true), face) +
      path(ribbon([at(w * .14, h * .82), at(w * .5, h * .92), at(w * .86, h * .8)], [.3, 1.4, .3]), p.stoneLight) +
      path(ribbon([at(w * .14, h * .16), at(w * .5, h * .06), at(w * .86, h * .18)], [.3, 1.8, .3]), p.stoneDark, 'opacity=".7"');
  }
  function rock(r, p, x, y, w, h, moss) {
    const pts = [pt(x - w, y), pt(x - w * .8, y - h * .7), pt(x - w * .2, y - h * between(r, .95, 1.15)), pt(x + w * .55, y - h * .85), pt(x + w, y - h * .15), pt(x + w * .4, y + h * .12), pt(x - w * .5, y + h * .12)];
    let s = path(smooth(pts, true), p.stone[Math.floor(r() * p.stone.length)]) +
      path(pebble(r, x - w * .18, y - h * .72, w * .45, h * .2, 8, .2), p.stoneLight, 'opacity=".85"') +
      path(pebble(r, x + w * .25, y - h * .08, w * .55, h * .18, 8, .2), p.stoneDark, 'opacity=".65"');
    if (moss) s += path(pebble(r, x + w * .05, y - h * .9, w * .5, h * .2, 11, .35), '#7E8F4A');
    return s;
  }

  /* ───── 장면 ───── */
  const P_SE = 3.2;
  function edge(garden) {
    const r = R(garden + 'edge'), a = r() * TAU, b = r() * TAU, c = r() * TAU;
    const rr = th => 1 + .05 * (.6 * Math.sin(2 * th + a) + .3 * Math.sin(5 * th + b) + .1 * Math.sin(11 * th + c));
    const at = th => {
      const R_ = rr(th) / Math.pow(Math.abs(Math.cos(th)) ** P_SE + Math.abs(Math.sin(th)) ** P_SE, 1 / P_SE);
      return { u: .5 + R_ * Math.cos(th) / 2, v: .5 + R_ * Math.sin(th) / 2 };
    };
    const inside = (u, v, k = 1) => {
      const x = 2 * u - 1, y = 2 * v - 1;
      return Math.abs(x) ** P_SE + Math.abs(y) ** P_SE <= (rr(Math.atan2(y, x)) * k) ** P_SE;
    };
    return { at, inside };
  }
  function bounds(garden) {
    const r = R(garden + 'zones'), a = r() * TAU, b = r() * TAU;
    const uAt = v => .5 + .06 * Math.sin(5 * v + a), vAt = u => .5 + .06 * Math.sin(4 * u + b);
    // 0 뒤, 1 왼쪽, 2 오른쪽, 3 앞
    const zoneOf = (u, v) => (u < uAt(v) ? 0 : 2) + (v < vAt(u) ? 0 : 1);
    return { uAt, vAt, zoneOf, near: (u, v) => Math.min(Math.abs(u - uAt(v)), Math.abs(v - vAt(u))) };
  }
  // 수종 → 사분면
  const QUAD = { cherry: 1, maple: 3, ginkgo: 2, willow: 0, olive: 0, oak: 1, beech: 2, birch: 3 };
  const OLD = { u: .24, v: .24 };

  function place(garden) {
    const E = edge(garden.id), B = bounds(garden.id), placed = [];
    const list = garden.zones.flatMap(z => z.trees.map(t => ({ title: t.title, much: t.much, zone: z })))
      .sort((a, b) => a.much - b.much);
    const dist = (a, b) => { const p = P(a.u, a.v), q = P(b.u, b.v); return Math.hypot(p.x - q.x, (p.y - q.y) * 2.1); };
    const pos = new Map();
    for (const t of list) {
      const r = R(t.title + 'pos'), q = QUAD[t.zone.species];
      let best = null, score = -1;
      for (let i = 0, tries = 0; i < 40 && tries < 3000; tries++) {
        const u = (q >= 2 ? .5 : 0) + r() * .5, v = (q % 2 ? .5 : 0) + r() * .5;
        if (!E.inside(u, v, .86) || B.zoneOf(u, v) !== q || B.near(u, v) < .045) continue;
        if (garden.id === 'science' && (Math.hypot(u - .5, v - .5) < .125 || (u + v > 1 && Math.abs(u - v) < .2 && u + v < 1.62))) continue;
        if (garden.id === 'history' && Math.hypot(u - OLD.u, v - OLD.v) < .13) continue;
        // 고목과 돌 고리가 앞 나무에 가리지 않게
        const at_ = P(u, v);
        if (garden.id === 'history' && Math.abs(at_.x - 800) < 205 && at_.y < 465) continue;
        i++;
        const s = Math.min(400, ...placed.map(o => dist(o, { u, v })));
        if (s > score) { score = s; best = { u, v }; }
      }
      pos.set(t.title, best); placed.push(best);
    }
    return pos;
  }

  function oldBranches() {
    const mk = (path, kids) => ({ title: path, path, bent: false, empty: false, children: kids });
    return Array.from({ length: 8 }, (_, i) => mk('고목' + i, Array.from({ length: 2 }, (_, j) =>
      mk(`고목${i}/${j}`, j === 0 ? [mk(`고목${i}/${j}/0`, []), mk(`고목${i}/${j}/1`, [])] : []))));
  }

  function drawScene(garden, stage) {
    const p = PRESETS[garden.preset], g = garden.id, sci = g === 'science';
    const E = edge(g), B = bounds(g);
    const Q = (u, v) => P(u, v);

    const shown = garden.zones.flatMap(z => z.trees.filter(t => stage === 'much' || !t.much).map(t => {
      const nodes = parseBranches(t.branches, stage);
      return { title: t.title, zone: z, nodes, N: count(nodes) };
    }));
    const total = shown.reduce((s, t) => s + t.N, 0);
    const d = clamp(Math.sqrt(total) / 12, .15, 1);
    const positions = place(garden);
    const zoneSpecies = [0, 1, 2, 3].map(q => (garden.zones.find(z => QUAD[z.species] === q) || {}).species);
    const treeGround = shown.map(t => positions.get(t.title));

    const rim = Array.from({ length: 192 }, (_, i) => E.at(i / 192 * TAU)).map(c => Q(c.u, c.v));
    let li = 0, ri = 0, fi = 0;
    rim.forEach((q, i) => { if (q.x < rim[li].x) li = i; if (q.x > rim[ri].x) ri = i; if (q.y > rim[fi].y) fi = i; });
    const front = [];
    for (let i = ri; ; i = (i + 1) % 192) { front.push(rim[i]); if (i === li) break; }
    front.reverse(); // 왼쪽 → 오른쪽
    const frontY = x => { let i = 0; while (i < front.length - 2 && front[i + 1].x < x) i++; const a = front[i], b = front[i + 1]; return lerp(a.y, b.y, clamp((x - a.x) / (b.x - a.x || 1), 0, 1)); };

    const L = front[0], Rt = front[front.length - 1];
    const cr = R(g + 'cone');
    const side = (from, dir) => Array.from({ length: 14 }, (_, i) => {
      const t = (i + 1) / 15, ledge = i % 3 === 1 ? 14 * (1 - t) + 5 : 0;
      return pt(lerp(from.x, 800 + dir * 22, t ** .85 * .35 + t ** 1.6 * .65) + dir * ledge + (cr() - .5) * 14, lerp(from.y, 868, t) + (cr() - .5) * 12);
    });
    const left = side(L, -1), right = side(Rt, 1);
    const tip = [pt(814, 876), pt(800, 882), pt(785, 875)];
    const conePts = [...front, ...right, ...tip, ...left.slice().reverse()];
    const coneD = 'M' + front.map(q => f(q.x) + ' ' + f(q.y)).join('L') + 'L' + smooth([Rt, ...right, ...tip, ...left.slice().reverse(), L]).slice(1) + 'Z';
    const inPoly = (x, y) => {
      let hit = false;
      for (let i = 0, j = conePts.length - 1; i < conePts.length; j = i++) {
        const a = conePts[i], b = conePts[j];
        if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };

    const rimD = smooth(rim.filter((_, i) => i % 2 === 0), true);
    let s = `<defs>
<linearGradient id="gSoil" x1="0" y1="440" x2="0" y2="880" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${p.soil[0]}"/><stop offset=".5" stop-color="${p.soil[1]}"/><stop offset="1" stop-color="${p.soil[2]}"/></linearGradient>
<linearGradient id="gSide" x1="0" x2="1"><stop offset="0" stop-color="${sci ? 'rgb(255 240 220)' : 'rgb(30 15 5)'}" stop-opacity="${sci ? .15 : .3}"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="${sci ? 'rgb(30 15 5)' : 'rgb(255 205 150)'}" stop-opacity="${sci ? .3 : .22}"/></linearGradient>
<linearGradient id="gFall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE6EA"/><stop offset=".6" stop-color="#8FCBD3" stop-opacity=".9"/><stop offset="1" stop-color="#8FCBD3" stop-opacity="0"/></linearGradient>
<radialGradient id="gPond" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="#3E8FA6"/><stop offset=".55" stop-color="#5FB3BE"/><stop offset="1" stop-color="#9BD6D2"/></radialGradient>
<linearGradient id="gDusk" x1="1" x2="0"><stop offset="0" stop-color="rgb(255,170,90)" stop-opacity=".45"/><stop offset=".6" stop-color="rgb(255,170,90)" stop-opacity="0"/></linearGradient>
<filter id="blur22" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="22"/></filter>
<filter id="blur9" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="blur6" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="6"/></filter>
<clipPath id="cCone"><path d="${coneD}"/></clipPath><clipPath id="cTop"><path d="${rimD}"/></clipPath></defs><g aria-hidden="true">`;

    /* 하늘의 먼 구름 */
    const sky = R(g + 'sky');
    for (const [cx, cy, k] of [[120, 150, 1], [1450, 105, 1.25], [1180, 60, .6], [330, 70, .7]]) {
      let c = '';
      for (let i = 0; i < 6; i++) c += wave(cx + (i - 2.5) * 30 * k, cy - Math.sin((i + .5) / 6 * Math.PI) * 16 * k, between(sky, 18, 30) * k, 5, i, sky, .08);
      s += path(c, p.cloud[2], 'opacity=".6"');
    }

    /* 1. 섬 밑 */
    s += path(coneD, 'url(#gSoil)') + '<g clip-path="url(#cCone)">';
    const strata = R(g + 'strata');
    const shifted = (dy, k) => front.filter((_, i) => i % 6 === 0 || i === front.length - 1).map(q => pt(800 + (q.x - 800) * k, q.y + dy + (strata() - .5) * 9));
    const lines = [[26, 1], [48, .97], [70, .93], [104, .86], [140, .78], [190, .66]].map(([dy, k]) => shifted(dy, k));
    const band = (a, b) => smooth(a) + 'L' + smooth(b.slice().reverse()).slice(1) + 'Z';
    s += path(band(front.filter((_, i) => i % 4 === 0 || i === front.length - 1), lines[0]), p.top);
    [[0, 1, p.bright], [2, 3, p.sand], [3, 4, p.soil[1]], [4, 5, p.soil[2]]].forEach(([a, b, c]) => {
      const lower = c === p.sand ? lines[a].map(q => pt(q.x, q.y + 11)) : lines[b];
      s += path(band(lines[a], lower), c, 'opacity=".92"');
    });
    s += path(band(lines[5], lines[5].map(q => pt(q.x, q.y + 12))), p.bright, 'opacity=".5"');
    // 흙 알갱이
    const grit = R(g + 'grit'), gritB = bucket();
    for (let i = 0; i < 900; i++) {
      const x = between(grit, 130, 1470), y = frontY(x) + grit() * 260;
      gritB.add(grit() < .5 ? p.soil[2] : p.sand, oval(x, y, between(grit, .7, 2.2), between(grit, .6, 1.4)));
    }
    s += gritB.out('opacity=".55"');
    // 박힌 돌
    const sr = R(g + 'rocks'), stones = 30 + Math.floor(sr() * 10);
    for (let i = 0, tries = 0; i < stones && tries < 800; tries++) {
      const x = between(sr, 150, 1450), y = between(sr, 470, 860);
      if (!inPoly(x, y) || y < frontY(x) + 34) continue;
      i++;
      const w = between(sr, 4, 15), h = w * between(sr, .6, .85);
      s += path(pebble(sr, x, y, w, h, 6 + Math.floor(sr() * 6), .2), sr() < .5 ? p.stone[0] : p.stone[1]) +
        path(ribbon([pt(x - w * .65, y - h * .2), pt(x - w * .1, y - h * .62), pt(x + w * .5, y - h * .45)], [.5, h * .3, .5]), p.stoneLight) +
        path(`M${f(x - w * .8)} ${f(y + h * .25)}Q${f(x)} ${f(y + h * 1.15)} ${f(x + w * .85)} ${f(y + h * .1)}Q${f(x)} ${f(y + h * .55)} ${f(x - w * .8)} ${f(y + h * .25)}Z`, p.stoneDark, 'opacity=".75"');
    }
    // 나무마다 실뿌리 하나, 모두 끝으로
    let hair = '', hair2 = '';
    shown.forEach(t => {
      const q = positions.get(t.title), x = Q(q.u, q.v).x, y = frontY(x) + 8, hr = R(t.title + 'rootlet');
      const a = pt(x, y), b = pt(800, 872), c = pt(lerp(x, 800, .12), lerp(y, 872, .62));
      const pts = sample(k => { const z = quad(a, c, b, k); z.x += Math.sin(k * 14 + hr() * .4) * 8 * Math.sin(k * Math.PI); return z; }, 18);
      hair += ribbon(pts, k => lerp(3.4, .9, k));
      for (const at of [4, 9, 13]) {
        const z = pts[at], dir = hr() < .5 ? -1 : 1;
        hair2 += ribbon([z, pt(z.x + dir * between(hr, 8, 16), z.y + between(hr, 8, 16)), pt(z.x + dir * between(hr, 16, 30), z.y + between(hr, 24, 40))], [1.6, 1, .3]);
      }
    });
    s += path(hair + hair2, '#D8BB8C', 'opacity=".55"');
    s += `<rect x="100" y="420" width="1400" height="480" fill="url(#gSide)"/>`;
    // 겉흙 아래 그늘
    s += path(ribbon(front.filter((_, i) => i % 4 === 0).map(q => pt(q.x, q.y + 16)), () => 18), '#2A170A', 'opacity=".28" filter="url(#blur6)"') + '</g>';
    // 매달린 흙덩이
    const hang = R(g + 'hang');
    for (const [x, y, w] of [[690, 842, 15], [912, 826, 12], [640, 806, 9]]) {
      s += line(`M${x} ${y - 22}q3 10 0 20`, p.soil[1], 1.5) + path(pebble(hang, x, y + 6, w, w * .75, 9, .22), p.soil[1]) + path(pebble(hang, x - w * .2, y + 2, w * .5, w * .3, 7, .2), p.bright);
    }

    /* 2. 풀 처마 */
    const fr = R(g + 'fringe');
    const eave = front.filter((_, i) => i % 3 === 0 || i === front.length - 1);
    s += path(band(eave, eave.map(q => pt(q.x, q.y + between(fr, 8, 15)))), p.grassEdge);
    let blades = '', blades2 = '';
    for (let x = L.x + 4; x < Rt.x - 4; x += between(fr, 4.5, 7.5)) {
      const y = frontY(x) + between(fr, 5, 10), len = between(fr, 5, 17), lean = (fr() - .5) * 6;
      const d_ = `M${f(x - 3.6)} ${f(y - 2)}Q${f(x - 1)} ${f(y + len * .5)} ${f(x + lean)} ${f(y + len)}Q${f(x + 2)} ${f(y + len * .35)} ${f(x + 3.6)} ${f(y - 2)}Z`;
      if (fr() < .35) blades2 += d_; else blades += d_;
    }
    s += path(blades, p.grassEdge) + path(blades2, p.grassDark);
    const vines = Math.round(3 + 9 * d);
    for (let i = 0; i < vines; i++) {
      const r = R(g + 'vine' + i), x = between(r, L.x + 60, Rt.x - 60), y = frontY(x) + 7, len = between(r, 24, 70);
      const a = pt(x, y), c = pt(x + (r() - .5) * 28, y + len * .5), e = pt(x + (r() - .5) * 18, y + len);
      s += line(smooth([a, c, e]), p.grassEdge, 1.4);
      let lv = '';
      for (let k = 1; k <= 3 + Math.floor(r() * 4); k++) { const z = quad(a, c, e, k / 7); lv += leaf(z.x + (k % 2 ? 4 : -4), z.y + 1, k % 2 ? .5 : 2.6, 8, 3.6); }
      s += path(lv, r() < .5 ? p.grassDark : p.grass);
    }

    /* 3. 폭포 */
    let mouth = null;
    if (sci) {
      for (let u = .55; u < 1.1; u += .004) if (!E.inside(u, B.vAt(u))) { mouth = { u: u - .004, v: B.vAt(u - .004) }; break; }
    }

    /* 4. 윗면 */
    s += path(rimD, p.grass) + '<g clip-path="url(#cTop)">';
    const pr = R(g + 'patch');
    let pl = '', pd = '';
    for (let i = 0; i < 26; i++) {
      const q = Q(pr(), pr()), rr = between(pr, 40, 110), d_ = oval(q.x, q.y, rr, rr * .5);
      if (i % 2) pl += d_; else pd += d_;
    }
    s += `<path d="${pl}" fill="${p.grassLight}" opacity=".6" filter="url(#blur22)"/><path d="${pd}" fill="${p.grassDark}" opacity=".5" filter="url(#blur22)"/>`;
    const tint = ['', '', '', ''];
    for (let u = .02; u < 1; u += .04) for (let v = .02; v < 1; v += .04) { const q = Q(u, v); tint[B.zoneOf(u, v)] += oval(q.x, q.y, 36, 17); }
    tint.forEach((dd, i) => { s += `<path d="${dd}" fill="${mix(p.grass, SPECIES[zoneSpecies[i]].light, .38)}" opacity=".62" filter="url(#blur9)"/>`; });
    s += path(smooth(rim.filter((_, i) => i % 4 === 0), true), 'none', `stroke="${p.grassLight}" stroke-width="12" opacity=".55" filter="url(#blur6)"`);

    /* 구획선 */
    const alongV = (u0, u1, n) => sample(k => { const u = lerp(u0, u1, k); return Q(u, B.vAt(u)); }, n);
    const alongU = (v0, v1, n) => sample(k => { const v = lerp(v0, v1, k); return Q(B.uAt(v), v); }, n);
    if (sci) {
      const road = pts => path(ribbon(pts, () => 17), '#C2AA7C', 'opacity=".75"') + path(ribbon(pts, i => 12 + Math.sin(i * 19) * 2.5), '#D9C49A');
      const roads = [alongU(-.05, .46, 16), alongU(.54, 1.05, 16), alongV(-.05, .46, 16)];
      s += roads.map(road).join('');
      const gr = R(g + 'gravel'), gv = bucket();
      roads.forEach(pts => { for (let i = 0; i < 70; i++) { const k = Math.floor(gr() * (pts.length - 1)), t = gr(); gv.add(gr() < .5 ? '#B29A70' : '#EBDDB9', oval(lerp(pts[k].x, pts[k + 1].x, t) + (gr() - .5) * 10, lerp(pts[k].y, pts[k + 1].y, t) + (gr() - .5) * 6, between(gr, 1, 2.4), between(gr, .8, 1.6))); } });
      s += gv.out();
      const stream = alongV(.52, mouth.u + .015, 26);
      const sw = k => lerp(24, 36, k);
      s += path(ribbon(stream, k => sw(k) + 12), '#CDBB94') + path(ribbon(stream, sw), '#8FD0D0') + path(ribbon(stream, k => sw(k) * .55), '#4FA2B4') + path(ribbon(stream, k => sw(k) * .2), '#3E8FA6');
      const wr = R(g + 'glint');
      let gl = '';
      for (let i = 1; i < stream.length - 1; i++) { const a = stream[i]; gl += `M${f(a.x - 5 + wr() * 6)} ${f(a.y - 4 + wr() * 8)}q4 .5 ${f(between(wr, 5, 10))} ${f(between(wr, 2, 4))}`; }
      s += line(gl, '#F4FFFF', 1.4, 'opacity=".7"');
    }
    /* 연못 */
    const pondPts = k => Array.from({ length: 40 }, (_, i) => {
      const th = i / 40 * TAU, c = Math.cos(th), sn = Math.sin(th);
      const rr = k * (1 + .08 * Math.sin(3 * th + 1) + .05 * Math.sin(7 * th)) / Math.pow(Math.abs(c) ** 2.4 + Math.abs(sn) ** 2.4, 1 / 2.4);
      return Q(.5 + .085 * rr * c, .5 + .075 * rr * sn);
    });
    if (sci) {
      s += path(smooth(pondPts(1.14), true), '#CDBB94') + path(smooth(pondPts(1), true), 'url(#gPond)');
      const c = Q(.5, .5);
      s += line(`M${f(c.x - 52)} ${f(c.y - 8)}q16 -6 34 -4M${f(c.x + 10)} ${f(c.y + 16)}q18 3 34 -5M${f(c.x - 8)} ${f(c.y - 22)}q10 -2 20 1`, '#F4FFFF', 1.5, 'opacity=".8"');
      const lr = R(g + 'lily'), pads = Math.round(4 + 3 * d);
      for (let i = 0; i < pads; i++) {
        const a = i * 2.4 + 1, rr = .35 + (i % 3) * .22, x = c.x + Math.cos(a) * 62 * rr, y = c.y + Math.sin(a) * 22 * rr + 3, w = between(lr, 7, 12), cut = lr() * TAU;
        s += path(`M${f(x)} ${f(y)}L${f(x + Math.cos(cut) * w)} ${f(y + Math.sin(cut) * w * .48)}A${f(w)} ${f(w * .48)} 0 1 1 ${f(x + Math.cos(cut - .34) * w)} ${f(y + Math.sin(cut - .34) * w * .48)}Z`, i % 2 ? '#5E9A3A' : '#7DB356');
        if (i === 1 || i === 3) s += path(leaf(x - 2, y - 2, -2.2, 7, 3) + leaf(x + 2, y - 2, -.9, 7, 3) + leaf(x, y - 3, -1.57, 8, 3), '#F29BB8') + path(oval(x, y - 1, 1.6, 1.2), '#F7D36B');
      }
    }
    /* 풀포기 */
    const blocked = (u, v, pad = 0) => sci && (Math.hypot(u - .5, v - .5) < .1 + pad || (u > .5 && Math.abs(v - B.vAt(u)) < .028 + pad) || B.near(u, v) < .018 + pad);
    const tr = R(g + 'tuft');
    let t1 = '', t2 = '', t3 = '';
    const tufts = Math.round(300 + 500 * d) + 300;
    for (let i = 0; i < tufts; i++) {
      const u = tr(), v = tr(), pickC = tr(), k = between(tr, .8, 1.45);
      if (!E.inside(u, v, .975) || blocked(u, v)) continue;
      const q = Q(u, v), d_ = `M${f(q.x - 2)} ${f(q.y)}q${f(-1.5 * k)} ${f(-4 * k)} ${f(-4 * k)} ${f(-7 * k)}M${f(q.x)} ${f(q.y)}q${f(.5 * k)} ${f(-5 * k)} ${f(-.5 * k)} ${f(-9 * k)}M${f(q.x + 2)} ${f(q.y)}q${f(1.5 * k)} ${f(-4 * k)} ${f(4 * k)} ${f(-6 * k)}`;
      if (pickC < .45) t1 += d_; else if (pickC < .8) t2 += d_; else t3 += d_;
    }
    s += line(t1, p.grassDark, 1.3) + line(t2, p.grassLight, 1.2) + line(t3, p.grassEdge, 1.2, 'opacity=".7"');
    s += '</g>';
    // 윗면 테두리의 풀
    const rb = R(g + 'rimgrass');
    let rimG = '';
    for (let i = 0; i < 192; i++) {
      const a = rim[i], b = rim[(i + 1) % 192];
      for (let k = 0; k < 2; k++) {
        const x = lerp(a.x, b.x, k / 2) + (rb() - .5) * 4, y = lerp(a.y, b.y, k / 2) + 2, h = between(rb, 4, 10);
        rimG += `M${f(x - 2.6)} ${f(y)}Q${f(x)} ${f(y - h * .6)} ${f(x + (rb() - .5) * 5)} ${f(y - h)}Q${f(x + 1)} ${f(y - h * .4)} ${f(x + 2.6)} ${f(y)}Z`;
      }
    }
    s += path(rimG, p.grassDark);

    if (sci) {
      const m = Q(mouth.u, mouth.v), r = R(g + 'fall');
      const fall = [pt(m.x - 3, m.y - 5), pt(m.x + 9, m.y + 4), pt(m.x + 13, m.y + 34), pt(m.x + 10, m.y + 90), pt(m.x + 12, m.y + 165)];
      s += path(ribbon(fall, [32, 28, 22, 17, 12]), 'url(#gFall)');
      let streaks = '';
      for (const o of [-7, -2, 3, 8]) streaks += smooth(fall.map((q, i) => pt(q.x + o * (1 - i * .14), q.y + r() * 4)));
      s += line(streaks, '#FFFFFF', 1.5, 'opacity=".65" stroke-dasharray="14 7 5 9"');
      s += `<g fill="#FFFFFF" opacity=".75" filter="url(#blur6)"><circle cx="${f(m.x + 11)}" cy="${f(m.y + 158)}" r="17"/><circle cx="${f(m.x - 6)}" cy="${f(m.y + 170)}" r="12"/><circle cx="${f(m.x + 29)}" cy="${f(m.y + 172)}" r="13"/></g>`;
    }

    /* 5~7. 그림자, 낮은 것, 서 있는 것 */
    let shadows = '', low = '';
    const items = [];
    const trees = [];
    const shadow = (x, y, rx) => {
      shadows += sci
        ? `<ellipse cx="${f(x + rx * .18)}" cy="${f(y + 2)}" rx="${f(rx)}" ry="${f(rx * .32)}" fill="${p.shadow}"/>`
        : `<ellipse cx="${f(x - rx * 1.25)}" cy="${f(y + 3)}" rx="${f(rx * 1.9)}" ry="${f(rx * .34)}" transform="rotate(-8 ${f(x)} ${f(y)})" fill="${p.shadow}"/>`;
    };
    const common = { garden: g, light: p.light, rim: p.rim, stone: p.stone };

    shown.forEach((t, index) => {
      const q = positions.get(t.title), at = Q(q.u, q.v), sp_ = t.zone.species, S = SPECIES[sp_];
      const tree = growTree(Object.assign({ title: t.title, species: sp_, nodes: t.nodes }, common));
      // 뒤쪽 큰 나무가 화면 위로 잘리지 않게 키우는 배율을 제한
      const k = t.N <= 2 ? 1.35 : clamp((at.y - 58) / -tree.hitTop, .85, 1.34);
      if (t.N > 2) shadow(at.x, at.y, tree.W * k * .42); else shadow(at.x, at.y, 20);
      const fr_ = R(t.title + 'flora');
      // 갓 심은 것은 풀꽃을 거의 두지 않는다
      const nf = Math.round(t.N < 3 ? 2 : (4 + 3 * Math.sqrt(t.N)) * (t.N >= 6 ? 1.3 : .8));
      for (let i = 0; i < nf; i++) {
        const a = fr_() * TAU, rr = Math.max(18, tree.W * k) * between(fr_, .18, .55);
        const x = at.x + Math.cos(a) * rr, y = at.y + Math.sin(a) * rr * .4, fs = R(t.title + 'fl' + i);
        const el = { y, svg: `<g transform="translate(${f(x)} ${f(y)}) scale(1.15)">${flower(S.flower, fs, 0, 0)}</g>` };
        items.push(el);
      }
      if (t.N >= 12 && S.fall) {
        let fallen = '';
        for (let i = 0; i < Math.round(8 * Math.sqrt(t.N)); i++) {
          const a = fr_() * TAU, rr = Math.sqrt(fr_()) * tree.W * k * .55, x = at.x + Math.cos(a) * rr, y = at.y + Math.sin(a) * rr * .38 + 3;
          fallen += sp_ === 'maple' ? cleft(x, y, 3.6, 5, .7, fr_()) : sp_ === 'ginkgo' ? `M${f(x)} ${f(y + 2)}l-4 -3q4 -3 8 0Z` : leaf(x, y, fr_() * 3, 6, 2.6);
        }
        low += path(fallen, S.fall);
      }
      if (t.N >= 20) {
        for (let i = 0; i < 3; i++) {
          const br = R(t.title + 'bush' + i), x = at.x + (i - 1) * tree.W * .27 + (br() - .5) * 20, y = at.y + between(br, 4, 14) - (i === 1 ? 12 : 0);
          if (i !== 1) items.push({ y, svg: bush(br, x, y, mix(S.light, p.grassDark, .55), br() < .5 ? S.accent : null) });
        }
      }
      const meta = { index, title: t.title, zone: t.zone.name, species: sp_, x: at.x, y: at.y, u: q.u, v: q.v, N: t.N, ringR: Math.max(22, tree.base * 1.7 * k), svg: tree.svg };
      const hitW = Math.max(28, Math.min(tree.hitW, tree.W) * .8), hitH = Math.max(24, -tree.hitTop);
      const hit = t.N <= 2
        ? `<ellipse cx="0" cy="${f(-hitH / 2)}" rx="${f(hitW / 2)}" ry="${f(hitH / 2 + 4)}" fill="transparent"/>`
        : `<ellipse cx="0" cy="${f(-hitH * .62)}" rx="${f(hitW / 2)}" ry="${f(hitH * .36)}" fill="transparent"/>`;
      items.push({ y: at.y, svg: `</g><a class="tree" data-i="${index}" href="../mockup-v2/board.html"><g transform="translate(${f(at.x)} ${f(at.y)}) scale(${k.toFixed(2)})">${tree.svg}${hit}</g></a><g aria-hidden="true">` });
      trees.push(meta);
    });

    /* 장식: 번호마다 고정 씨앗, 많이 자라면 번호만 늘어난다 */
    function bush(r, x, y, color, dot) {
      const n = 3 + Math.floor(r() * 3), parts = Array.from({ length: n }, () => ({ x: x + (r() - .5) * 28, y: y - between(r, 5, 17), r: between(r, 8, 16), s: r() * 9 }));
      let back = '', midd = '', high = '', lv = '';
      parts.forEach(c => {
        back += wave(c.x + 1.5, c.y + 3, c.r * 1.08, 6, c.s, r);
        midd += wave(c.x, c.y, c.r * .92, 6, c.s, r);
        high += wave(c.x - c.r * .22 * (sci ? 1 : -1), c.y - c.r * .28, c.r * .5, 5, c.s, r, .16);
        for (let i = 0; i < 9; i++) { const a = r() * TAU; lv += leaf(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r * .85, a, 7, 2.5); }
      });
      let s_ = path(back, mix(color, '#1E3320', .35)) + path(midd + lv, color) + path(high, mix(color, '#FFF3C4', .35));
      if (dot) { let dd = ''; for (let i = 0; i < 9; i++) { const c = pick(r, parts); dd += oval(c.x + (r() - .5) * c.r * 1.4, c.y - r() * c.r * .8, 2, 2); } s_ += path(dd, dot); }
      return s_;
    }
    function scatterPlace(key, maxPad, avoidTree) {
      const r = R(g + key);
      for (let k = 0; k < 30; k++) {
        const u = r(), v = r();
        if (!E.inside(u, v, .95) || blocked(u, v, maxPad)) continue;
        if (!sci && (B.near(u, v) < .03 || Math.hypot(u - OLD.u, v - OLD.v) < .11)) continue;
        if (avoidTree && treeGround.some(o => Math.hypot(o.u - u, o.v - v) < avoidTree)) continue;
        return { u, v, q: Q(u, v), r };
      }
      return null;
    }
    // 뒤쪽 가장자리의 낮은 덤불 띠: 숲의 깊이 (자랄수록 촘촘)
    for (let i = 0; i < Math.round(70 * d); i++) {
      const r = R(g + 'hedge' + i), along = between(r, .05, .95), inset = between(r, .025, .11);
      const u = i % 2 ? along : inset, v = i % 2 ? inset : along;
      if (!E.inside(u, v, .96) || blocked(u, v, .02) || treeGround.some(o => Math.hypot(o.u - u, o.v - v) < .05)) continue;
      if (!sci && B.near(u, v) < .03) continue;
      const q = Q(u, v), S = SPECIES[zoneSpecies[B.zoneOf(u, v)]];
      shadow(q.x, q.y, 20);
      items.push({ y: q.y, svg: bush(r, q.x, q.y, mix(S.mid, p.grassEdge, .72), r() < .4 ? S.light : null) });
    }
    for (let i = 0; i < Math.round(40 * d); i++) {
      const s_ = scatterPlace('shrub' + i, .02, .06);
      if (!s_) continue;
      const S = SPECIES[zoneSpecies[B.zoneOf(s_.u, s_.v)]];
      // 뒤와 가장자리에 모아 숲의 깊이를 만든다
      shadow(s_.q.x, s_.q.y, 18);
      items.push({ y: s_.q.y, svg: bush(s_.r, s_.q.x, s_.q.y, mix(S.light, p.grassDark, .62), s_.r() < .3 ? S.mid : null) });
    }
    for (let i = 0; i < Math.round(340 * d); i++) {
      const s_ = scatterPlace('flower' + i, .008, 0);
      if (!s_) continue;
      const S = SPECIES[zoneSpecies[B.zoneOf(s_.u, s_.v)]];
      items.push({ y: s_.q.y, svg: flower(S.flower, s_.r, s_.q.x, s_.q.y) });
    }
    for (let i = 0; i < Math.round(6 + 8 * d); i++) {
      const s_ = scatterPlace('boulder' + i, .015, .05);
      if (!s_) continue;
      const w = between(s_.r, 7, 17);
      shadow(s_.q.x, s_.q.y, w * 1.1);
      items.push({ y: s_.q.y, svg: rock(s_.r, p, s_.q.x, s_.q.y, w, w * between(s_.r, .65, .9), sci || s_.r() < .5) });
    }

    if (sci) {
      // 연못가 돌, 부들
      const pr_ = R(g + 'shore'), shore = pondPts(1.12);
      for (let i = 0; i < 40; i += 2) {
        if (i % 40 < 6) continue; // 시냇물 나가는 곳
        const q = shore[i];
        if (pr_() < .75) items.push({ y: q.y + 2, svg: rock(pr_, p, q.x, q.y + 2, between(pr_, 5, 11), between(pr_, 4, 8), pr_() < .35) });
      }
      const cat = Math.round(5 + 4 * d);
      for (let i = 0; i < cat; i++) {
        const r = R(g + 'cat' + i), q = shore[(21 + i * 2 + (i > 4 ? 8 : 0)) % 40], x = q.x + (r() - .5) * 12, y = q.y + 3, h = between(r, 24, 40), lean = (r() - .5) * 9;
        items.push({ y, svg: path(ribbon([pt(x - 3, y), pt(x - 6, y - h * .45), pt(x - 10, y - h * .65)], [2.6, 1.8, .3]) + ribbon([pt(x + 2, y), pt(x + 5, y - h * .4), pt(x + 10, y - h * .55)], [2.6, 1.8, .3]), '#5E8A3A') + line(`M${f(x)} ${f(y)}Q${f(x)} ${f(y - h / 2)} ${f(x + lean)} ${f(y - h)}`, '#6E9A45', 1.5) + path(ribbon([pt(x + lean * .78, y - h * .8), pt(x + lean * .9, y - h * .9), pt(x + lean, y - h)], [3.5, 5, 3]), '#7A4E2E') });
      }
    } else {
      /* 돌담 */
      const walls = [[t => ({ u: t, v: B.vAt(t) }), 'v'], [t => ({ u: B.uAt(t), v: t }), 'u']];
      let seg = 0;
      for (const [fn, name] of walls) {
        let chunk = [], lenAcc = 0;
        const flush = () => {
          if (chunk.length > 1) { wallSeg(chunk, seg++); }
          chunk = chunk.slice(-1); lenAcc = 0;
        };
        for (let t = 0; t <= 1; t += .012) {
          const c = fn(t);
          if (!E.inside(c.u, c.v, .97) || Math.hypot(c.u - .5, c.v - .5) < .062) { flush(); chunk = []; continue; }
          const q = Q(c.u, c.v);
          if (chunk.length) lenAcc += Math.hypot(q.x - chunk[chunk.length - 1].x, q.y - chunk[chunk.length - 1].y);
          chunk.push(q);
          if (lenAcc >= 40) flush();
        }
        flush();
      }
      function wallSeg(pts, id) {
        const r = R(g + 'wall' + id), broken = r() < .12, h = 7.4;
        const a = pts[0], b = pts[pts.length - 1];
        const [s0, s1] = a.x < b.x ? [a, b] : [b, a];
        const len = Math.hypot(s1.x - s0.x, s1.y - s0.y) || 1, tx = (s1.x - s0.x) / len, ty = (s1.y - s0.y) / len;
        const courses = broken ? 1 + Math.floor(r() * 2) : 3;
        let out = path(ribbon(pts.map(q => pt(q.x, q.y - courses * h / 2)), () => courses * h - 1), p.stoneDark);
        for (let c = 0; c < courses; c++) {
          for (let at = (c % 2) * -4; at < len; ) {
            const w = between(r, 9, 17);
            out += stoneBlock(r, p, s0.x + tx * at, s0.y + ty * at - c * h, tx, ty, w + .8, h + between(r, -1, 1.5), p.stone[Math.floor(r() * 4)]);
            at += w;
          }
        }
        if (!broken) {
          for (let at = 0; at < len; ) {
            const w = between(r, 14, 21), x = s0.x + tx * at, y = s0.y + ty * at - 3 * h;
            out += stoneBlock(r, p, x, y + 1, tx, ty, w + 1, 7.5, p.stone[Math.floor(r() * 4)]);
            if (r() < .5) out += path(pebble(r, x + tx * w / 2, y + ty * w / 2 - 6, w * .3, 2.4, 9, .35), '#7E8F4A');
            at += w;
          }
          if (stage === 'much' && r() < .3) {
            const x = s0.x + tx * len * r(), y = s0.y + ty * (x - s0.x) / (tx || 1) - 28;
            const c = pt(x + 4, y + 13), e = pt(x - 2, y + between(r, 20, 28));
            let lv = '';
            for (let k = 0; k < 12; k++) { const z = quad(pt(x, y), c, e, k / 11); lv += leaf(z.x + (r() - .5) * 12, z.y, r() * TAU, 6, 3); }
            out += line(smooth([pt(x, y), c, e]), '#3D5F33', 1.2) + path(lv, '#4F7A3A');
          }
        } else {
          for (let i = 0; i < 4 + Math.floor(r() * 2); i++) {
            const at = r() * len;
            out += rock(r, p, s0.x + tx * at + (r() - .5) * 12, s0.y + ty * at + between(r, 4, 12), between(r, 4, 8), between(r, 3, 6), false);
          }
        }
        shadow((a.x + b.x) / 2, (a.y + b.y) / 2, 20);
        items.push({ y: Math.max(a.y, b.y) - 3, svg: out });
      }

      /* 고목과 돌 고리 */
      const at = Q(OLD.u, OLD.v);
      const old = growTree(Object.assign({ title: '고목', species: 'oak', nodes: oldBranches(), H: 212, gnarl: true }, common));
      const oldSvg = old.svg
        .replaceAll('#3D5F33', '#2F4A2C').replaceAll('#5E8445', '#476A3A').replaceAll('#5A4130', '#4B3A2E').replaceAll(' class="b"', '');
      shadow(at.x, at.y, 100);
      const rr_ = R(g + 'ring');
      const ringStones = Array.from({ length: 17 }, (_, i) => {
        const a = (i + .5) / 17 * TAU, x = at.x + Math.cos(a) * 66, y = at.y + Math.sin(a) * 22;
        return { y, svg: stoneBlock(rr_, p, x - 8, y + 4, 1, Math.cos(a) * .15, between(rr_, 12, 18), between(rr_, 7, 11), p.stone[Math.floor(rr_() * 4)]) };
      });
      ringStones.forEach(o => items.push(o));
      const oldK = Math.min(1, (at.y - 58) / -old.hitTop);
      items.push({ y: at.y, svg: `<g transform="translate(${f(at.x)} ${f(at.y)}) scale(${oldK.toFixed(2)})">${oldSvg}</g>` });

      /* 선돌 */
      const nm = 1 + Math.floor(R(g + 'menhirs')() * 3) + 1;
      for (let i = 0; i < Math.min(nm, 3); i++) {
        const r = R(g + 'menhir' + i), u = [.37, .09, .4][i], v = [.1, .37, .3][i], q = Q(u, v), h = between(r, 24, 36), w = between(r, 7, 11);
        shadow(q.x, q.y, w * 1.3);
        items.push({ y: q.y, svg: path(smooth([pt(q.x - w, q.y), pt(q.x - w * .75, q.y - h * .7), pt(q.x - w * .3, q.y - h), pt(q.x + w * .5, q.y - h * .92), pt(q.x + w * .8, q.y - h * .4), pt(q.x + w, q.y), pt(q.x, q.y + 3)], true), p.stone[1]) +
          path(ribbon([pt(q.x - w * .45, q.y - h * .75), pt(q.x, q.y - h * .93), pt(q.x + w * .45, q.y - h * .82)], [1, 5, 1]), p.stoneLight) +
          path(ribbon([pt(q.x - w * .55, q.y - h * .68), pt(q.x - w * .65, q.y - h * .35), pt(q.x - w * .7, q.y - 3)], [1, 4.5, 1]), p.stoneDark, 'opacity=".6"') +
          path(pebble(r, q.x + w * .2, q.y - h * .12, w * .7, 4, 10, .35), '#7E8F4A') });
      }
    }

    items.sort((a, b) => a.y - b.y);
    s += `<g clip-path="url(#cTop)" style="mix-blend-mode:multiply">${shadows}</g>${low}` + items.map(i => i.svg).join('');
    // 정렬된 나무 순서 = DOM 순서
    trees.sort((a, b) => a.y - b.y);

    /* 8. 노을 덧칠 */
    if (!sci) s += `<g style="mix-blend-mode:soft-light;pointer-events:none"><path d="${rimD}" fill="url(#gDusk)"/><path d="${coneD}" fill="url(#gDusk)"/></g>`;

    /* 10. 구름 바다 */
    s += '<g style="pointer-events:none">';
    const shade = sci ? '#B9D3DA' : '#DFA592';
    const rows = [[856, p.cloud[0], 36, 66, .94], [892, p.cloud[1], 38, 74, .98], [930, p.cloud[2], 42, 82, 1]];
    rows.forEach(([y, color, r0, r1, op], row) => {
      const r = R(g + 'cloud' + row);
      let body = '', hi = '', under = '';
      for (let x = -520 + row * 33; x < 2120; x += between(r, 62, 96)) {
        // 원뿔 끝 아래는 낮춰서 뿌리가 지나가게
        const dip = row === 0 ? 18 * Math.exp(-(((x - 800) / 130) ** 2)) : 0;
        const rr = between(r, r0, r1), cy = y + between(r, -9, 9) + dip + (row === 0 ? Math.sin(x / 190) * 12 : 0);
        const lobe = (cx, yy, k) => smooth(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU, m = k * (1 + .07 * Math.sin(5 * a + cx)); return pt(cx + Math.cos(a) * m * 1.6, yy + Math.sin(a) * m * .72); }), true);
        under += lobe(x + 4, cy - 5, rr * 1.03);
        body += lobe(x, cy, rr);
        body += lobe(x - rr * .55, cy - rr * .42, rr * .52) + lobe(x + rr * .35, cy - rr * .5, rr * .4);
        hi += lobe(x - 14, cy - rr * .36, rr * .5);
      }
      body += `M-700 ${y + 24}H2300V980H-700Z`;
      s += path(under, shade, 'opacity=".55" filter="url(#blur6)"') + path(body, color, `opacity="${op}"`) + path(hi, '#FFFFFF', `opacity="${row < 2 ? .6 : .35}" filter="url(#blur6)"`);
    });
    // 원뿌리 첫 토막: 섬 끝에서 아래로
    const main = [pt(800, 868), pt(797, 886), pt(803, 903), pt(800, 922)];
    s += path(ribbon(main, [26, 19, 17, 18]), '#7A5236') + path(ribbon(main.map(q => pt(q.x + 4, q.y)), [8, 6, 5, 4]), '#533826') +
      path(ribbon([pt(795, 874), pt(776, 892), pt(770, 912)], [7, 4, .6]) + ribbon([pt(806, 876), pt(822, 890), pt(838, 898)], [6, 3, .6]) + ribbon([pt(800, 896), pt(812, 910), pt(814, 920)], [4, 2.5, 1]), '#7A5236');
    s += '</g></g>';
    return { svg: s, trees, positions };
  }

  /* ───── 하나의 뿌리 ───── */
  const ERAS = ['고대', '중세', '근대', '현대'];
  const ERA_EDGE = [[-3000, 500], [500, 1500], [1500, 1900], [1900, 2030]];
  const eraOf = y => y < 500 ? 0 : y < 1500 ? 1 : y < 1900 ? 2 : 3;

  function growRoot(fragments, mode) {
    const list = fragments.map((fr, i) => Object.assign({ order: i }, fr)).sort((a, b) => a.year - b.year || a.order - b.order);
    const n = list.length, g = clamp(n / 45, .15, 1);
    const W = 1320 * (.2 + .8 * g), H = 820 * (.62 + .38 * g);
    const half = yn => W / 2 * (.12 + .88 * yn ** .75);

    list.forEach((c, i) => {
      const band = eraOf(c.year), [a, b] = ERA_EDGE[band];
      const inBand = clamp((c.year - a) / (b - a), 0, 1);
      c.yn = .07 + .93 * (band + inBand * .92) / 4;
      c.y = c.yn * H;
      // 이름 해시로 흩되, 연도 순 번호의 황금비를 섞어 부채가 고르게 차게
      const s = clamp(((hash(c.title) / 2 ** 32 * .35 + (i * .618) * 1) % 1) * 2 - 1, -1, 1);
      c.x = s * half(c.yn);
    });
    for (let k = 0; k < 30; k++) {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = list[i], b = list[j];
        if (Math.abs(a.y - b.y) < 26 && Math.abs(a.x - b.x) < 90) {
          const push = (90 - Math.abs(a.x - b.x)) / 2, s = a.x <= b.x ? -1 : 1;
          a.x += s * push; b.x -= s * push;
        }
      }
      list.forEach(c => c.x = clamp(c.x, -half(c.yn) * 1.05, half(c.yn) * 1.05));
    }

    const crown = { x: 0, y: 0, kids: 0, sub: 0 };
    list.forEach((c, i) => {
      let best = null, bs = Infinity;
      for (const par of [crown, ...list.slice(0, i)]) {
        const dx = c.x - par.x, dy = c.y - par.y;
        if (dy < 12 && par !== crown) continue;
        // 머리점에서 조각으로 뻗는 빛살에서 벗어난 만큼 벌점: 부채꼴이 된다
        const off = Math.abs(par.x - c.x * par.y / c.y);
        const penalty = par === crown ? Math.max(0, par.kids - 5) * 120 : 45 * Math.max(0, par.kids - 1);
        const score = Math.hypot(dx, dy) * .8 + off * 2.2 + penalty;
        if (score < bs) { bs = score; best = par; }
      }
      c.parent = best; best.kids++; c.kids = 0; c.sub = 0;
    });
    for (let i = n - 1; i >= 0; i--) { list[i].sub++; list[i].parent.sub += list[i].sub; }

    const width = s => 1.6 + 2.1 * Math.sqrt(s);
    const rootW = width(crown.sub) * 1.35;
    const main = [], hairs = [];
    let hairD = '';
    const shadeBy = [];
    const addHair = (pts, key) => {
      const r = R(key + 'hair');
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
        for (let t = 0; t < l; t += 10) {
          const x = lerp(a.x, b.x, t / l), y = lerp(a.y, b.y, t / l), s = r() < .5 ? -1 : 1;
          hairD += `M${f(x)} ${f(y)}q${f(s * between(r, 2, 4))} ${f(between(r, 0, 2))} ${f(s * between(r, 3, 8))} ${f(between(r, 2, 7))}`;
        }
      }
    };
    function lateral(from, ang, len, w0, key, depth) {
      const r = R(key);
      const end = pt(from.x + Math.cos(ang) * len, from.y + Math.sin(ang) * len);
      const c = pt((from.x + end.x) / 2 + (r() - .5) * len * .35, (from.y + end.y) / 2 - len * .08);
      const pts = sample(t => { const q = quad(from, c, end, t); q.x += Math.sin(t * 9 + r()) * len * .025; return q; }, 8);
      hairs.push(ribbon(pts, t => lerp(w0, .25, t)));
      addHair(pts, key);
      if (depth > 0) {
        const m = Math.floor(r() * 3);
        for (let i = 0; i < m; i++) {
          const k = 3 + Math.floor(r() * 4);
          lateral(pts[k], ang + (r() < .5 ? -1 : 1) * between(r, .5, 1), len * .5, w0 * .6, key + i, depth - 1);
        }
      }
    }

    list.forEach(c => {
      const par = c.parent, r = R(c.title + 'link');
      const dx = c.x - par.x, dy = Math.max(10, c.y - par.y), len = Math.hypot(dx, dy);
      const a = pt(par.x, par.y), b = pt(c.x, c.y);
      const c1 = pt(par.x + .12 * dx, par.y + .42 * dy), c2 = pt(c.x - .35 * dx, c.y - .4 * dy);
      const k = 2 + Math.floor(r() * 2), ph = r() * TAU, amp = Math.min(9, len * .05);
      const base = sample(t => cubic(a, c1, c2, b, t), 14);
      const nm = normals(base);
      const pts = base.map((q, i) => { const t = i / 14, o = amp * Math.sin(k * Math.PI * t + ph) * Math.sin(Math.PI * t); return pt(q.x + nm[i].x * o, q.y + nm[i].y * o); });
      c.pts = pts;
      const w = width(c.sub), start = par === crown ? Math.min(rootW, w * 1.5) : Math.min(width(par.sub), w * 1.35);
      const wf = t => t < .3 ? lerp(start, w, t / .3) : lerp(w, w * .85, (t - .3) / .7);
      c.d = ribbon(pts, wf);
      let extra = '';
      if (w > 3) extra += path(ribbon(pts.map((q, i) => pt(q.x + wf(i / 14) * .3, q.y)), t => wf(t) * .34), 'rgb(60,40,25)', 'opacity=".35"');
      if (w > 4) extra += line(smooth(pts.map((q, i) => pt(q.x - wf(i / 14) * .3, q.y))), '#FFF3DA', 1.2, 'opacity=".45"');
      shadeBy[c.order] = extra;
      if (!c.sub || c.sub === 1) {
        const m = 4 + Math.floor(r() * 4);
        for (let i = 0; i < m; i++) {
          const ang = Math.PI / 2 + (r() - .5) * 1.4, l = between(r, 14, 38);
          lateral(b, ang, l, 1.5, c.title + 'tip' + i, 0);
        }
      }
      const m = 1 + Math.floor(len / 70) + (mode === 'mini' ? 0 : 1);
      for (let i = 0; i < m; i++) {
        const r2 = R(c.title + 'side' + i), idx = 2 + Math.floor(r2() * 10), q = pts[idx], q2 = pts[idx + 1];
        const dir = Math.atan2(q2.y - q.y, q2.x - q.x);
        let ang = dir + (i % 2 ? 1 : -1) * rad(between(r2, 30, 65));
        if (Math.sin(ang) < .15) ang = Math.cos(ang) > 0 ? .25 : Math.PI - .25;
        lateral(q, ang, between(r2, 30, 90) * (.6 + .4 * g), Math.min(2.8, w * .5), c.title + 'lat' + i, 1);
      }
    });

    // 머리점에서 부채처럼 퍼지는 굵은 곁줄기 (지식이 늘면 함께 는다)
    let fan = '';
    const fans = 4 + Math.floor(n / 3.5);
    for (let i = 0; i < fans; i++) {
      const r = R('fan' + i), s = (((i * .618 + .08) % 1) * 2 - 1);
      const yn = between(r, .3, .75) * (1 - Math.abs(s) * .35);
      const end = pt(s * half(yn) * 1.08, yn * H);
      const a = pt(s * rootW * .3, -6), c1 = pt(end.x * .08, end.y * .42), c2 = pt(end.x * .68, end.y * .62);
      const base = sample(t => cubic(a, c1, c2, end, t), 18), nm = normals(base), ph = r() * 6;
      const pts = base.map((q, k) => { const t = k / 18, o = 7 * Math.sin(3 * Math.PI * t + ph) * Math.sin(Math.PI * t); return pt(q.x + nm[k].x * o, q.y + nm[k].y * o); });
      fan += ribbon(pts, t => lerp(rootW * .26, .4, t ** .8));
      addHair(pts, 'fan' + i);
      for (let k = 0; k < 4; k++) {
        const idx = 6 + k * 3, q = pts[idx], q2 = pts[Math.min(18, idx + 1)];
        let ang = Math.atan2(q2.y - q.y, q2.x - q.x) + (k % 2 ? 1 : -1) * between(r, .45, .9);
        if (Math.sin(ang) < .1) ang = Math.cos(ang) > 0 ? .2 : Math.PI - .2;
        lateral(q, ang, between(r, 30, 85), 2.2, 'fanlat' + i + k, 1);
      }
    }

    // 머리 위로 이어지는 원뿌리
    const stemTop = mode === 'mini' ? -46 : -70;
    const stem = ribbon([pt(0, stemTop), pt(-3, stemTop * .62), pt(2, stemTop * .25), pt(0, 12)], [rootW * .95, rootW, rootW * 1.25, rootW * 1.35]);
    const flare = [-1, -.45, .45, 1].map(s => ribbon([pt(s * rootW * .2, -14), pt(s * rootW * .8, 8), pt(s * rootW * 2.1, 30)], [rootW * .55, rootW * .3, .6])).join('');

    const gid = 'rootGrad-' + mode;
    const bandY = i => (.07 + .93 * i / 4) * H;
    let bg = '';
    const br = R('bands');
    const bottom = 940, x0 = -1400, x1 = 1400;
    for (let i = 0; i < 4; i++) {
      const y = i === 0 ? bandY(0) - 20 : bandY(i), next = i === 3 ? bottom + 400 : bandY(i + 1);
      const topLine = sample(t => pt(lerp(x0, x1, t), y + (br() - .5) * 12), 28);
      bg += path(smooth(topLine) + `L${x1} ${f(next + 30)}L${x0} ${f(next + 30)}Z`, i % 2 ? '#2A201A' : '#2E231C');
      bg += line(smooth(topLine), '#4A3A2E', 1.5, 'opacity=".6"');
      let dots = '';
      for (let k = 0; k < 90; k++) dots += oval(lerp(-800, 800, br()), y + 10 + br() * (Math.min(next, bottom) - y - 14), between(br, 1.5, 5), between(br, 1, 3));
      bg += path(dots, '#3D3027', 'opacity=".8"');
    }

    const grad = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="${f(H)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7A5236"/><stop offset=".22" stop-color="#CDB38A"/><stop offset=".5" stop-color="#E6D3B1"/></linearGradient></defs>`;
    const fill = `url(#${gid})`;
    let s = grad + `<g aria-hidden="true">${mode === 'full' ? bg : ''}`;
    s += `<g class="rest">${path(fan, fill, 'opacity=".8"')}${path(hairs.join(''), fill, 'opacity=".78"')}${line(hairD, '#E6D3B1', .5, 'opacity=".38"')}</g>`;
    s += list.map(c => `<g class="seg" data-f="${c.order}">${path(c.d, fill)}${shadeBy[c.order]}</g>`).join('');
    s += path(stem + flare, fill) + path(ribbon([pt(rootW * .27, stemTop), pt(rootW * .3, stemTop * .4), pt(rootW * .38, 10)], [rootW * .3, rootW * .36, rootW * .4]), 'rgb(60,40,25)', 'opacity=".35"');
    s += list.map(c => `<path class="hl" data-f="${c.order}" d="${c.d}"/>`).join('');
    list.forEach(c => {
      const w = width(c.sub), rx = .9 * w + 2, ry = .7 * w + 1.5, r = R(c.title + 'knot');
      s += `<g class="seg" data-f="${c.order}">${path(pebble(r, c.x, c.y, rx, ry, 9, .13), '#F4D9A6')}${path(`M${f(c.x - rx * .1)} ${f(c.y + ry * .9)}Q${f(c.x + rx * 1.1)} ${f(c.y + ry * .6)} ${f(c.x + rx * .75)} ${f(c.y - ry * .6)}Q${f(c.x + rx * .55)} ${f(c.y + ry * .3)} ${f(c.x - rx * .1)} ${f(c.y + ry * .9)}Z`, 'rgb(60,40,25)', 'opacity=".38"')}</g>`;
    });
    s += '</g>';

    const nodes = list.map(c => {
      const chain = [];
      for (let q = c; q !== crown; q = q.parent) chain.push(q.order);
      return { order: c.order, x: c.x, y: c.y, year: c.year, label: c.label, title: c.title, tree: c.tree, tip: !c.kids, parentYear: c.parent === crown ? null : c.parent.year, chain };
    });
    const spread = Math.max(...nodes.map(q => q.x)) - Math.min(...nodes.map(q => q.x));
    return { svg: s, nodes, W, H, spread, rootW, stemTop, eras: ERAS.map((name, i) => ({ name, y: (bandY(i) + bandY(i + 1)) / 2 })) };
  }

  window.SilvaArt = { hash, rng, P, smooth, ribbon, PRESETS, SPECIES, parseBranches, count, drawScene, growTree, growRoot };
})();
