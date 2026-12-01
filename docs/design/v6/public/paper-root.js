// 종이 위 연필 뿌리: 문자열과 자리 정보만 만든다. DOM을 만지지 않고, 사용자 글자를 문자열에 넣지 않는다.
// docs/design/v4/paper-root.js 를 그대로 옮긴 ES 모듈. 다른 점: 갈래 줄은 opts.lanes, 조각이 없으면 띠 경계 없음, crowd().
import { hash, rng, smooth, ribbon } from './art.js';

  const ERAS = ['고대', '중세', '근대', '현대'];
  const ERA_EDGE = [[-3000, 500], [500, 1500], [1500, 1900], [1900, 2030]];
  const eraOf = y => y < 500 ? 0 : y < 1500 ? 1 : y < 1900 ? 2 : 3;
  const H = 1000;
  const bandY = i => (.07 + .93 * i / 4) * H;

  const R = s => rng(hash(s));
  const f = n => Math.round(n * 10) / 10;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const between = (r, a, b) => a + (b - a) * r();
  const pt = (x, y) => ({ x, y });
  const sample = (fn, n) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  const cubic = (a, c, d, b, t) => {
    const s = 1 - t;
    return pt(s * s * s * a.x + 3 * s * s * t * c.x + 3 * s * t * t * d.x + t * t * t * b.x,
      s * s * s * a.y + 3 * s * s * t * c.y + 3 * s * t * t * d.y + t * t * t * b.y);
  };
  const normals = c => c.map((_, i) => {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    return pt(-dy / l, dx / l);
  });
  const lead = (d, w, o, extra) => `<path d="${d}" fill="none" stroke="var(--lead)" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round"${extra || ''}/>`;
  // 손으로 한 번에 긋는 선: 가운데가 살짝 휜다
  const flick = (r, a, ang, len) => {
    const e = pt(a.x + Math.cos(ang) * len, a.y + Math.sin(ang) * len), k = (r() - .5) * len * .3;
    return { e, m: pt((a.x + e.x) / 2 - Math.sin(ang) * k, (a.y + e.y) / 2 + Math.cos(ang) * k), d: '' };
  };
  const stroke = (a, s) => `M${f(a.x)} ${f(a.y)}Q${f(s.m.x)} ${f(s.m.y)} ${f(s.e.x)} ${f(s.e.y)}`;

  const halfAt = (yn, W) => W / 2 * (.06 + .94 * yn ** .8);

  // lanes: 나무마다 정해진 갈래 줄
  function place(list, lanes) {
    const T = lanes.length, L = new Set(list.map(c => c.tree)).size;
    const W = 1080 * (.38 + .62 * clamp(L / 22, 0, 1));
    for (const c of list) {
      const band = eraOf(c.year), [a, b] = ERA_EDGE[band];
      const yn = .07 + .93 * (band + clamp((c.year - a) / (b - a), 0, 1) * .92) / 4;
      const lane = (lanes.indexOf(c.tree) + .5) / T * 2 - 1;
      const j = (R(c.id + 'j')() * 2 - 1) * .35 / T;
      const phase = R(c.tree + 'wave')() * Math.PI * 2;
      c.y = yn * H;
      c.half = halfAt(yn, W);
      c.x = (lane + j) * c.half + Math.sin(yn * 4 + phase) * .03 * W;
    }
    return W;
  }

  const widthOf = sub_ => 1.5 + 2.6 * Math.sqrt(sub_);

  function connect(list) {
    const crown = { id: null, x: 0, y: 0, kids: [], sub: 0 };
    list.forEach((c, i) => {
      let best = null, score = Infinity;
      for (const p of [crown, ...list.slice(0, i)]) {
        const dx = c.x - p.x, dy = c.y - p.y;
        if (p !== crown && dy < 12) continue;
        const off = Math.abs(p.x - c.x * p.y / c.y);
        const penalty = p === crown ? Math.max(0, p.kids.length - 2) * 160 : 45 * Math.max(0, p.kids.length - 1);
        const s = Math.hypot(dx, dy) * .8 + off * 2.2 + penalty - (p.tree === c.tree ? 40 : 0);
        if (s < score) { score = s; best = p; }
      }
      c.up = best; best.kids.push(c); c.kids = []; c.sub = 0;
    });
    for (let i = list.length - 1; i >= 0; i--) { list[i].sub++; list[i].up.sub += list[i].sub; }
    return crown;
  }

  // 지식이 없는 잔뿌리 부채 (손그림 5): 굵은 갈래가 갈라지고 또 갈라진다.
  // 나무 수(L)로만 늘어나므로 새 조각 하나에는 변하지 않는다.
  function fanRoots(W, L) {
    const out = ['', '', '', '']; // 굵은 것 → 잔선
    const spreadK = .5 + .5 * W / 1080;
    function limb(key, a, c1, c2, e, wide, level) {
      const r = R(key);
      const base = sample(t => cubic(a, c1, c2, e, t), 14), nb = normals(base), ph = r() * 6.3;
      const amp = Math.min(7, Math.hypot(e.x - a.x, e.y - a.y) * .03);
      const mid = base.map((q, n) => { const o = amp * Math.sin(n / 14 * 9 + ph) * Math.sin(Math.PI * n / 14); return pt(q.x + nb[n].x * o, q.y + nb[n].y * o); });
      const nm = normals(mid);
      // 두 줄 윤곽이 끝에서 만난다: 연필로 뿌리를 그리는 방식
      for (const side of wide > 2 ? [-.5, .5] : [0])
        out[level] += smooth(mid.map((q, n) => { const o = side * wide * (1 - n / 14) + (r() - .5) * .9; return pt(q.x + nm[n].x * o, q.y + nm[n].y * o); }));
      const forks = level === 0 ? 5 : level === 1 ? 4 : level === 2 ? 1 : 0;
      for (let k = 0; k < forks; k++) {
        const n = clamp(Math.round(2 + (k + r() * .7) / forks * 10), 2, 12), from = mid[n], to = mid[n + 1];
        const dir = Math.atan2(to.y - from.y, to.x - from.x);
        // 바깥쪽이 더 많이 벌어진다
        const outward = e.x < 0 ? 1 : -1, way = k % 3 === 2 ? -outward : outward;
        const ang = clamp(dir + way * between(r, .3, .75), .04, Math.PI - .04);
        const len = level === 0 ? between(r, 110, 220) * spreadK : level === 1 ? between(r, 45, 105) : between(r, 24, 46);
        const end = pt(from.x + Math.cos(ang) * len, from.y + Math.sin(ang) * len);
        const bend = pt(from.x + Math.cos(dir) * len * .4, from.y + Math.sin(dir) * len * .4);
        limb(key + k, from, bend, pt((bend.x + end.x) / 2, (bend.y + end.y) / 2 + len * .08), end, wide * .45, level + 1);
      }
    }
    const spread = W / 1080, count = 5 + Math.round(Math.min(L, 22) / 5);
    for (let i = 0; i < count; i++) {
      const r = R('limb' + i), s = ((i * .618 + .04) % 1) * 2 - 1;
      // 바깥 갈래는 얕게 눕고 가운데 갈래는 깊이 내려간다
      const yn = (.78 - .5 * Math.abs(s) ** 1.3) * between(r, .85, 1.08);
      const end = pt(s * 520 * spread * between(r, .9, 1.08), yn * H * (.55 + .45 * spread));
      limb('limb' + i, pt(s * 11, between(r, -2, 8)), pt(end.x * .06, end.y * .45), pt(end.x * .55, end.y * .72), end, between(r, 9, 15) * spread, 0);
    }
    return lead(out[0], 1.1, '.6') + lead(out[1], .95, '.52') + lead(out[2], .85, '.48') + lead(out[3], .7, '.42');
  }

  function growPaperRoot(fragments, opts) {
    const { latest, lanes } = opts;
    const list = fragments.map((fr, i) => Object.assign({ order: i }, fr)).sort((a, b) => a.year - b.year || a.order - b.order);
    const W = place(list, lanes);
    const crown = connect(list);

    // 같은 굵기·불투명도의 선은 경로 하나에 모은다
    const faded = [['.8', '.55', ''], ['1.05', '.64', ''], ['1.3', '.72', '']];
    const fresh = ['', '', ''];
    let wash = '', side = '', fine = '', tassel = '', freshLen = 0;

    for (const c of list) {
      const p = c.up, r = R(c.id + 'link');
      const dx = c.x - p.x, dy = c.y - p.y, len = Math.hypot(dx, dy);
      const base = sample(t => cubic(p, pt(p.x + .1 * dx, p.y + .5 * dy), pt(c.x - .35 * dx, c.y - .35 * dy), c, t), 14);
      const nb = normals(base), waves = 2 + Math.floor(r() * 2), ph = r() * 6.3, amp = Math.min(5, len * .03);
      const mid = base.map((q, i) => {
        const t = i / 14, o = amp * Math.sin(waves * Math.PI * t + ph) * Math.sin(Math.PI * t);
        return pt(q.x + nb[i].x * o, q.y + nb[i].y * o);
      });
      const nm = normals(mid);
      c.d = smooth(mid);

      const k = Math.min(10, 1 + Math.floor(1.7 * Math.sqrt(c.sub))), w = widthOf(c.sub);
      // 부모 쪽은 부모 다발만큼 굵게 시작해 아래로 가늘어진다
      const start = p === crown ? w * 1.5 : Math.min(widthOf(p.sub), w * 1.7);
      const isFresh = latest && (c.id === latest || p.id === latest);
      if (isFresh) freshLen = Math.max(freshLen, len * 1.2);
      if (w > 3) wash += ribbon(mid, t => lerp(start, w * .6, t));
      for (let i = 0; i < k; i++) {
        const off = (k > 1 ? i / (k - 1) - .5 : 0) * w, j1 = (r() - .5) * 1.2, j2 = (r() - .5) * 1.2, ph2 = r() * 6.3;
        const pts = mid.map((q, n) => {
          const t = n / 14;
          const o = off * lerp(start / w, .55, t) + lerp(j1, j2, t) * 1.6 + Math.sin(t * 11 + ph2) * 1.1;
          return pt(q.x + nm[n].x * o, q.y + nm[n].y * o);
        });
        const b = Math.floor(r() * 3), d = smooth(pts);
        if (isFresh) fresh[b] += d; else faded[b][2] += d;
      }

      // 곁뿌리: 바깥·아래로
      const n = 1 + Math.floor(len / 70);
      for (let i = 0; i < n; i++) {
        const s = R(c.id + 'side' + i), idx = Math.round(between(s, .2, .8) * 14), a = mid[idx], q = mid[idx + 1];
        const dir = Math.atan2(q.y - a.y, q.x - a.x);
        let way = a.x > 0 ? -1 : 1; // 화면 각도: 오른쪽 갈래는 각을 줄여야 바깥
        if (i % 2) way = -way;
        const ang = clamp(dir + way * between(s, 30, 70) * Math.PI / 180, .12, Math.PI - .12);
        const l = between(s, 12, 40), root = flick(s, a, ang, l);
        side += stroke(a, root);
        const m = Math.floor(s() * 3);
        for (let h = 0; h < m; h++) {
          const t = between(s, .3, .8), from = pt(lerp(a.x, root.e.x, t), lerp(a.y, root.e.y, t));
          fine += stroke(from, flick(s, from, ang + (s() < .5 ? -1 : 1) * between(s, .5, 1), l * .5));
        }
      }
      // 끝 조각의 술
      if (!c.kids.length) {
        const s = R(c.id + 'tip'), m = 3 + Math.floor(s() * 4);
        for (let i = 0; i < m; i++) tassel += stroke(c, flick(s, c, Math.PI / 2 + (s() - .5) * 1.4, between(s, 8, 24)));
      }
    }

    let svg = fanRoots(W, new Set(list.map(c => c.tree)).size);
    // 시대 경계: 아주 흐린 물결 연필선
    for (let i = 1; i < 4 && list.length; i++) {
      const s = R('band' + i);
      svg += lead(smooth(sample(t => pt(lerp(-1400, 1400, t), bandY(i) + (s() - .5) * 10), 40)), 1, '.14', ' stroke-dasharray="3 7"');
    }
    if (wash) svg += `<path d="${wash}" fill="var(--lead-wash)"/>`;
    svg += lead(side, .7, '.5') + lead(fine + tassel, .5, '.45');
    svg += faded.map(([w, o, d]) => d ? lead(d, w, o) : '').join('');
    svg += fresh.map((d, i) => d ? lead(d, +faded[i][0] + .4, '.98', ' class="fresh"') : '').join('');

    // 지표선과 풀 획
    const g = R('ground');
    let ground = smooth(sample(t => pt(lerp(-100, 100, t), -1 + (g() - .5) * 5), 12));
    for (let i = 0; i < 7; i++) {
      const x = lerp(-82, 82, (i + g() * .7) / 7);
      ground += `M${f(x)} -2q${f((g() - .5) * 5)} ${f(-6 - g() * 5)} ${f((g() - .5) * 14)} ${f(-10 - g() * 9)}M${f(x + 3)} -2q1 -4 ${f(3 + g() * 5)} ${f(-5 - g() * 5)}`;
    }
    svg += lead(ground, .9, '.6');

    // 마디: 적은 곳은 속 찬 점, 아직인 곳은 빈 동그라미
    for (const c of list) {
      svg += c.mine
        ? `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="3.4" fill="var(--lead)"/>`
        : `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="4.6" fill="var(--paper)" stroke="var(--lead)" stroke-width="1.3"/>`;
    }

    const nodes = list.map(c => ({
      id: c.id, year: c.year, label: c.label, title: c.title, tree: c.tree, mine: c.mine, leaf: c.leaf,
      x: c.x, y: c.y, half: c.half, parent: c.up.id, kids: c.kids.map(k => k.id), sub: c.sub, tip: !c.kids.length, d: c.d,
    }));
    return { svg, nodes, crown: { x: 0, y: 0, sub: crown.sub }, W, freshLen: Math.ceil(freshLen), eras: ERAS.map((name, i) => ({ name, y: bandY(i) + 28 })) };
  }

  // 머리점 → id의 조상 + id에서 아래로 끝까지 (위에서 아래 순서)
  function strandOf(nodes, id) {
    const by = new Map(nodes.map(n => [n.id, n]));
    const out = [];
    for (let n = by.get(id); n; n = by.get(n.parent)) out.unshift(n);
    for (let n = by.get(id); n && n.kids.length;) {
      const kids = n.kids.map(k => by.get(k)), tree = n.tree;
      n = kids.sort((a, b) => (b.tree === tree) - (a.tree === tree) || b.sub - a.sub || a.year - b.year)[0];
      out.push(n);
    }
    return out;
  }

  // 끝 이름의 자리. 뿌리 화면의 이름 배치와 crowd 가 같이 쓴다.
  const nameWidth = (label, u) => [...label].reduce((s, c) => s + (c === ' ' ? .35 : 1), 0) * 13 * u;
  const nameSpots = (n, w, u) => {
    const h = 16 * u, gap = 11 * u;
    return [[n.x + gap, n.y - h / 2], [n.x - gap - w, n.y - h / 2], [n.x - w / 2, n.y + 26], [n.x - w / 2, n.y - gap - h]]
      .map(([x, y]) => ({ x0: x, x1: x + w, y0: y, y1: y + h }));
  };
  const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  // 이름이 피해야 할 곳: 마디와 머리점의 풀
  const taken = nodes => [...nodes.map(n => ({ x0: n.x - 5, x1: n.x + 5, y0: n.y - 5, y1: n.y + 5 })), { x0: -110, x1: 110, y0: -30, y1: 8 }];

  // 이름을 다 놓을 수 없이 몰린 끝 조각 묶음(id 오름차순). 창 크기와 상관없게 u 는 고정값을 받는다.
  function crowd(nodes, u) {
    const tips = nodes.filter(n => n.tip).sort((a, b) => a.x - b.x);
    const boxes = taken(nodes), failed = new Set();
    for (const n of tips) {
      const spot = nameSpots(n, nameWidth(n.label, u), u).find(s => s.x0 > -600 && s.x1 < 600 && !boxes.some(b => overlaps(s, b)));
      if (spot) boxes.push(spot); else failed.add(n.id);
    }
    // 오른쪽 자리 상자가 서로 겹치는 것끼리 한 묶음
    const right = tips.map(n => nameSpots(n, nameWidth(n.label, u), u)[0]);
    const group = tips.map((_, i) => i);
    const top = i => group[i] === i ? i : (group[i] = top(group[i]));
    tips.forEach((_, i) => { for (let j = 0; j < i; j++) if (overlaps(right[i], right[j])) group[top(i)] = top(j); });
    const sets = new Map();
    tips.forEach((n, i) => sets.set(top(i), [...(sets.get(top(i)) || []), n]));
    return [...sets.values()].filter(m => m.length > 1 && m.some(n => failed.has(n.id))).map(m => m.map(n => n.id).sort((a, b) => a - b));
  }

export { ERAS, eraOf, growPaperRoot, strandOf, crowd, nameWidth, nameSpots, overlaps, taken };
