// 버려도 되는 시안. 가짜 AI, 메모리 상태. 설계: ../tree-v1.md
// 핵심 규칙: 획의 자리는 씨앗 이름, 부모 점, 자기 번호로만 정한다. 한번 붙인 획은 다시 건드리지 않는다.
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
const angle = (a, b) => Math.atan2(b.x - a.x, a.y - b.y) / deg;
const normal = (a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return pt(-(b.y - a.y) / l, (b.x - a.x) / l); };

/* ───── 기하 ───── */
const J = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const ROOT_OFF = [-18, 22, -48, 52, -78, 82];
const SEED = pt(400, 540);

function shape(title) {
  const R = (key) => rng(hash(`${title}|${key}`));
  const phase = R('trunk')() * Math.PI * 2;
  const trunk = Array.from({ length: 15 }, (_, j) => (j ? pt(400 + 8 * Math.sin(0.8 * j + phase), 516 - 25 * j) : pt(400, 516)));
  const limb = (key, origin, a0, turn, L0, decay, n) => {
    const P = [origin], A = [a0];
    for (let k = 1; k <= n; k++) {
      const a = turn(a0, k) + (R(key + k)() - 0.5) * 4;
      A.push(a);
      P.push(go(P[k - 1], a, L0 * decay ** (k - 1)));
    }
    return { key, P, A };
  };
  const first = R('side')() < 0.5 ? 1 : -1;
  const bough = (q) => {
    const s = (q % 2 ? 1 : -1) * first, j = J[q];
    return { ...limb(`b${q}`, trunk[j], s * (72 - 2.6 * j), (a0, k) => a0 - s * 1.0 * (k - 1), 24 * (1.1 - 0.035 * j), 0.95, 10), s, j };
  };
  const root = (m) => ({
    ...limb(`r${m}`, pt(400, 542), 180 + ROOT_OFF[m], (a0, k) => (a0 < 180 ? Math.min(180, a0 + 3 * (k - 1)) : Math.max(180, a0 - 3 * (k - 1))), 26, 0.94, 9),
    j: 3,
  });
  return { R, trunk, boughs: J.map((_, q) => bough(q)), roots: ROOT_OFF.map((_, m) => root(m)) };
}

// 연필 한 획: 양 끝은 떨림이 0이라 이웃 마디와 틈이 없다.
function pencil(R, a, b, w0, w1, strands, key, width = 1) {
  const len = Math.hypot(b.x - a.x, b.y - a.y), n = normal(a, b);
  const line = (r, offset) => {
    const bend = (r() - 0.5) * len * 0.18;
    const c = pt((a.x + b.x) / 2 + n.x * bend, (a.y + b.y) / 2 + n.y * bend);
    return smooth(Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      const o = offset * lerp(w0, w1, t) + (r() - 0.5) * 0.7 * Math.sin(Math.PI * t);
      return pt((1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x + n.x * o, (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y + n.y * o);
    }));
  };
  let out = '';
  for (let i = 0; i < strands; i++) {
    const offset = strands > 1 ? i / (strands - 1) - 0.5 : 0;
    out += `<path pathLength="1" d="${line(R(`${key}s${i}`), offset)}" stroke-width="${width}" stroke-opacity=".8"/>`;
    if (!i) out += `<path class="ghost" pathLength="1" d="${line(R(`${key}g`), offset)}" stroke-width=".6" stroke-opacity=".35"/>`;
  }
  return out;
}
const ring = (p) => `<path class="node" pathLength="1" stroke-width="1.1" d="M${f(p.x - 4.5)} ${f(p.y)}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0"/>`;

function twigAt(R, limb, i) {
  const N = limb.P.length - 1, k = 1 + (Math.floor(i / 2) % N);
  const a = limb.P[k], turn = limb.A[k] + (i % 2 ? 48 : -48);
  const len = clamp(16 - 0.7 * limb.j, 6, 14) + R(`${limb.key}t${i}`)() * 3;
  return { k, a, b: go(a, turn, len), turn, len };
}
function shadeAt(limb, h) {
  const t = (0.1 + h * 0.618) % 1, lens = limb.P.slice(1).map((p, i) => Math.hypot(p.x - limb.P[i].x, p.y - limb.P[i].y));
  let rest = t * lens.reduce((s, l) => s + l, 0), k = 0;
  while (k < lens.length - 1 && rest > lens[k]) rest -= lens[k++];
  const u = rest / lens[k], p = limb.P[k], q = limb.P[k + 1], n = normal(p, q), side = h % 2 ? -3 : 3;
  const a = pt(lerp(p.x, q.x, u) + n.x * side, lerp(p.y, q.y, u) + n.y * side), turn = limb.A[k + 1] + 28;
  return { k, a, b: go(a, turn, 7), turn };
}

/* ───── 상태 ───── */
let state, geo, clock = 0, run = 0, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const blank = () => ({ title: '', notes: [], trunk: 0, boughs: 0, drawn: [], selected: 0, pushing: false });

function slot(ms) {
  if (still) return 0;
  const now = performance.now(), start = Math.max(now, clock);
  clock = start + ms;
  return start - now;
}

// 그림에 붙인다. make 는 늘 같은 요소를 만든다(다시 그려 보기에서 같은 문자열).
function attach(record, d, delay) {
  const g = record.make();
  const rush = !still && clock - performance.now() > 1500;
  const dur = rush ? 120 : d;
  const node = g.querySelector('.node');
  const start = delay ?? slot(dur + (node ? 260 : 0));
  g.querySelectorAll('path').forEach((p, i) => {
    const late = p.classList.contains('dash');
    p.style.setProperty('--t', `${p === node ? start + dur : start + (late ? i * 40 : 0)}ms`);
    p.style.setProperty('--d', `${p === node ? 260 : late ? 140 : dur}ms`);
  });
  if (g.classList.contains('lbl')) { g.style.setProperty('--t', `${start}ms`); g.style.setProperty('--d', '500ms'); }
  $('strokes').append(g);
  record.g = g;
  return g;
}
function draw(markup, d, { end, trail, delay, className = 's' } = {}) {
  const record = {
    d, end, trail,
    make: () => { const g = sv('g', { class: className }); g.innerHTML = markup; return g; }, // 숫자와 고정 속성만 든 문자열
  };
  state.drawn.push(record);
  attach(record, d, delay);
  return record;
}
function label(words, x, y, anchor, className, turn = 0) {
  const record = {
    d: 500,
    make: () => {
      const g = sv('g', { class: 's lbl', stroke: 'none' }), text = sv('text', { x: f(x), y: f(y), 'text-anchor': anchor, class: className, transform: `rotate(${f(turn)} ${f(x)} ${f(y)})` });
      text.textContent = words;
      g.append(text);
      return g;
    },
  };
  state.drawn.push(record);
  attach(record, 500);
}
const cut = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);
const dur = (a, b) => clamp(Math.hypot(b.x - a.x, b.y - a.y) * 6, 180, 520);

function sprout() {
  const { R } = geo, r = R('ground');
  const ground = Array.from({ length: 13 }, (_, i) => pt(220 + i * 30, 540 + (r() - 0.5) * 5));
  let grass = '';
  for (let i = 0; i < 7; i++) {
    const x = 400 + (i - 3) * (40 + r() * 8);
    grass += `M${f(x)} 539q${f((r() - 0.5) * 3)} ${f(-4 - r() * 3)} ${f((r() - 0.5) * 8)} ${f(-7 - r() * 6)}`;
  }
  const path = (d, w = 1, o = 0.7) => `<path pathLength="1" d="${d}" stroke-width="${w}" stroke-opacity="${o}"/>`;
  draw(path(smooth(ground)) + path(grass, 0.8, 0.6), 520);
  const leaf = (x, y, a) => {
    const dx = Math.cos(a * deg) * 6, dy = Math.sin(a * deg) * 6, nx = -Math.sin(a * deg) * 4, ny = Math.cos(a * deg) * 4;
    return `M${f(x)} ${f(y)}q${f(dx + nx)} ${f(dy + ny)} ${f(dx * 2)} ${f(dy * 2)}q${f(-dx - nx)} ${f(-dy - ny)} ${f(-dx * 2)} ${f(-dy * 2)}`;
  };
  draw(pencil(R, SEED, geo.trunk[0], 3, 2.5, 2, 'stem') + path(leaf(401, 517, -30) + leaf(399, 516, 210)), 420);
  const strata = [610, 680, 750].map((y) => smooth(Array.from({ length: 13 }, (_, i) => pt(40 + i * 60, y + (r() - 0.5) * 6)))).join('');
  draw(`<path class="dash" d="${strata}" stroke-width="1" stroke-opacity=".16" stroke-dasharray="3 7"/>`, 140);
}

function trunkTo(j, node) {
  while (state.trunk < j) {
    const k = ++state.trunk, a = geo.trunk[k - 1], b = geo.trunk[k];
    const w = (i) => 7 - 0.32 * i, strands = k <= 4 ? 3 : k <= 9 ? 2 : 1;
    const mark = node && k === j ? ring(b) : '';
    var record = draw(pencil(geo.R, a, b, w(k - 1), w(k), strands, `t${k}`, 1.15) + mark, 420, { end: { ...b, a: angle(a, b) }, trail: geo.trunk.slice(0, k + 1) });
  }
  return record;
}
function segment(limb, k, node, lead) {
  const a = limb.P[k - 1], b = limb.P[k], bough = limb.key[0] === 'b', w = bough && k <= 2 ? 3.2 * 0.85 ** k : 1;
  return draw(pencil(geo.R, a, b, w, w * 0.85, bough && k <= 2 ? 2 : 1, `${limb.key}k${k}`) + (node ? ring(b) : ''), dur(a, b),
    { end: { ...b, a: limb.A[k] }, trail: [...lead, ...limb.P.slice(0, k + 1)] });
}
function flick(mark, key, ms, node, trail) {
  const n = normal(mark.a, mark.b), c = pt((mark.a.x + mark.b.x) / 2 + n.x * (mark.len || 7) * 0.15, (mark.a.y + mark.b.y) / 2 + n.y * (mark.len || 7) * 0.15);
  const d = `M${f(mark.a.x)} ${f(mark.a.y)}Q${f(c.x)} ${f(c.y)} ${f(mark.b.x)} ${f(mark.b.y)}`;
  return draw(`<path pathLength="1" d="${d}" stroke-width="1" stroke-opacity=".75"/>${node ? ring(mark.b) : ''}`, ms,
    { end: { ...mark.b, a: mark.turn }, trail: [...trail, mark.a, mark.b] });
}

// 줄 하나 → 획 하나
function strokeFor(note, answered) {
  if (note.kind === 'seed') {
    if (answered && state.trunk < 14) return trunkTo(state.trunk + 1, true);
    const n = note.n++;
    if (n < 54) return segment(geo.roots[n % 6], Math.floor(n / 6) + 1, answered, []);
    const m = n < 162 ? (n - 54) % 6 : n % 6, limb = geo.roots[m];
    if (n < 162) { const t = twigAt(geo.R, limb, Math.floor((n - 54) / 6)); return flick(t, 'tw', 220, answered, limb.P.slice(0, t.k + 1)); }
    const s = shadeAt(limb, Math.floor((n - 162) / 6));
    return flick(s, 'sh', 140, answered, limb.P.slice(0, s.k + 1));
  }
  const limb = geo.boughs[note.q], lead = geo.trunk.slice(0, limb.j + 1), n = note.n++;
  if (n < 9) return segment(limb, n + 2, answered, lead);
  if (n < 29) { const t = twigAt(geo.R, limb, n - 9); return flick(t, 'tw', 220, answered, [...lead, ...limb.P.slice(0, t.k + 1)]); }
  const s = shadeAt(limb, n - 29);
  return flick(s, 'sh', 140, answered, [...lead, ...limb.P.slice(0, s.k + 1)]);
}

/* ───── 어긋난 가지 ───── */
function astray(end) {
  const side = Math.sign(end.x - 400) || 1;
  const turn = dir(end.a + 40).x * side >= dir(end.a - 40).x * side ? end.a + 40 : end.a - 40;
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
  [/(무거운|무게가\s*큰).*(먼저|빨리|더\s*빨리)\s*(떨어|낙하)/u, '공기 저항이 없으면 무게와 상관없이 같은 빠르기로 떨어져요.'],
  [/태양이\s*지구\s*(주위|둘레)/u, '지구가 태양 주위를 돌아요.'],
  [/만리장성.*(우주|달)에서.*보/u, '만리장성은 폭이 좁아서 우주에서 맨눈으로는 거의 보이지 않아요.'],
];
const wrong = (text) => (text.endsWith('?') || /아직|않|아니|없|못|모르/.test(text) ? undefined : WRONG.find(([re]) => re.test(text))?.[1]);

/* ───── 가짜 미네르바 ───── */
const QUESTIONS = {
  '물체는 왜 떨어질까?': ['떨어지는 걸 본 적 있는 것 하나만 떠올려 볼래?', '그때 물체는 어느 쪽으로 움직였어?', '왜 하필 그쪽일까?', '끌어당기는 게 있다면 무엇이 끌어당길까?', '가벼운 것과 무거운 것을 같이 놓으면 어떻게 될 것 같아?', '공기가 없다면 무엇이 달라질까?', '친구에게 한 문장으로 설명하면?'],
  '달은 왜 안 떨어질까?': ['달도 지구가 끌어당길까?', '그런데 왜 땅에 닿지 않을까?', '공을 아주 세게 옆으로 던지면 어떻게 될까?'],
  '깃털은 왜 천천히 떨어질까?': ['깃털이 떨어질 때 무엇이 깃털을 막을까?', '깃털을 뭉치면 어떻게 될까?'],
};
function questions(title) {
  if (QUESTIONS[title]) return QUESTIONS[title];
  const x = cut(title, 12);
  return [`“${x}”에 대해 이미 아는 것 하나는?`, '그걸 어디서 처음 알게 됐어?', '왜 그런 것 같아?', '그게 아니라면 무엇이 달라질까?', '일상에서 비슷한 걸 본 적 있어?', `“${x}”를 친구에게 한 문장으로 말하면?`, '아직 헷갈리는 부분은 어디야?', '그걸 확인하려면 무엇을 해 보면 될까?'];
}
function question(note) {
  if (note.kind === 'seed' && state.trunk >= 14) note.open = null;
  else note.open = questions(note.title)[note.ask] || null;
  refresh();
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
  const path = sv('path', { d: smooth(p), pathLength: 1 });
  if (grow && !still) { path.setAttribute('class', 'grow'); path.style.setProperty('--t', `${Math.max(0, clock - performance.now())}ms`); }
  $('strand').append(path);
}
const lastOf = (note) => note?.last;
function refresh() {
  const note = current(), input = $('write');
  $('empty').style.display = note ? 'none' : '';
  $('where').textContent = !note ? '심을 궁금증' : state.pushing ? '새 궁금증' : cut(note.title, 20);
  input.placeholder = !note ? '궁금한 것 하나 (예: 물체는 왜 떨어질까?)…' : state.pushing ? '더 알고 싶은 것…' : note.open ? '내 말로 답하기…' : '한 줄 쓰기…';
  $('ask').replaceChildren(...(note?.open && !state.pushing ? [el('small', {}, '미네르바'), note.open] : []));
  $('push').hidden = !note || state.boughs >= 12;
  $('other').hidden = !note?.open;
  $('full').hidden = state.boughs < 12;
  state.notes.forEach((n, i) => n.button.setAttribute('aria-pressed', i === state.selected));
  $('hint').replaceChildren();
  if (note?.open) {
    const spot = note.kind === 'seed' ? geo.trunk[state.trunk + 1] : note.n < 9 ? geo.boughs[note.q].P[note.n + 2] : null;
    if (spot) $('hint').append(sv('circle', { cx: f(spot.x), cy: f(spot.y), r: 4.5, fill: 'none', stroke: 'var(--lead)', 'stroke-dasharray': '1.5 2', opacity: 0.35 }));
  }
}
function select(i) {
  state.selected = i;
  state.pushing = false;
  refresh();
  strand(lastOf(current()));
}
function section(note) {
  const index = state.notes.length;
  note.button = el('button', { type: 'button', onclick: () => { select(index); $('write').focus(); }, onfocus: () => strand(lastOf(note)) }, note.title);
  note.list = el('ol');
  $('notes').append(el('section', {}, el(note.kind === 'seed' ? 'h1' : 'h2', {}, note.button), note.list));
  state.notes.push(note);
}
const seen = (node) => { const box = $('notes'); box.scrollTop += node.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + 30; };

function plant(title) {
  state.title = title;
  geo = shape(title);
  section({ title, kind: 'seed', n: 0, ask: 0, open: null });
  sprout();
  label(cut(title, 17), 384, 520, 'end', 'seed');
  refresh();
  later(() => question(state.notes[0]), 700);
}

function push(title) {
  const q = state.boughs++, limb = geo.boughs[q], note = { title, kind: 'bough', q, n: 0, ask: 0, open: null };
  trunkTo(limb.j);
  note.last = segment(limb, 1, false, geo.trunk.slice(0, limb.j + 1));
  // 이름은 가지를 따라 바로 위에 손글씨처럼 적는다.
  const a = limb.A[3] * deg, at = pt(limb.P[1].x - Math.cos(a) * limb.s * 8, limb.P[1].y - Math.sin(a) * limb.s * 8);
  label(cut(title, 13), at.x, at.y, limb.s < 0 ? 'end' : 'start', 'name', limb.A[3] - 90 * limb.s);
  section(note);
  state.selected = state.notes.length - 1;
  state.pushing = false;
  strand(note.last, true);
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
  if (answered) {
    note.open = null;
    note.ask++;
    later(() => question(note), 900);
  }
  refresh();
  seen(li);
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
  for (const id of ['strokes', 'hint', 'strand', 'notes']) $(id).replaceChildren();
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
  ['line', '늘 아래쪽, 땅 쪽으로 움직였다.'],
  ['line', '지구가 무언가를 끌어당기는 것 같다.'],
  ['line', '지구가 끌어당기는 것 같다.'],
  ['line', '무거운 물체가 먼저 떨어진다.'],
  ['rewrite', '공기만 없으면 무거운 것도 가벼운 것도 같이 떨어진다.'],
  ['push', '달은 왜 안 떨어질까?'],
  ['line', '끌어당기긴 하는데 옆으로 빨리 움직여서 계속 비껴 간다.'],
  ['line', '떨어지면서 동시에 옆으로 지나가는 셈이다.'],
  ['line', '아주 세게 던지면 땅이 둥글어서 계속 빗나갈 것 같다.'],
  ['line', '그래서 달은 지구 둘레를 돈다?'],
  ['push', '깃털은 왜 천천히 떨어질까?'],
  ['line', '공기가 받쳐 준다.'],
  ['line', '뭉치면 공기를 덜 받아서 빨리 떨어질 것 같다.'],
  ['select', 0],
  ['line', '공기가 없으면 망치와 깃털이 같이 떨어진다고 들었다.'],
  ['line', '떨어질수록 점점 빨라진다.'],
  ['line', '높은 곳에서 떨어지면 더 아프다.'],
  ['line', '물체는 지구 쪽으로 끌려가면서 떨어지는 거다.'],
];
function act([kind, value]) {
  if (kind === 'plant') plant(value);
  else if (kind === 'push') push(value);
  else if (kind === 'select') select(value);
  else if (kind === 'rewrite') current().rewrite(value);
  else write(value);
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const settle = () => sleep(still ? 250 : Math.max(0, clock - performance.now()) + 900);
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
  $('strand').replaceChildren();
  const each = Math.min(120, 8000 / Math.max(1, state.drawn.length));
  for (const record of state.drawn) attach(record, each);
  await settle();
  if (mine !== run) return;
  busy(false);
  state.notes.forEach((n) => { n.open = null; });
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
function check() {
  const was = still;
  still = true;
  const strokes = () => $('strokes').innerHTML.replace(/ style="[^"]*"/g, '');
  const apply = (steps) => steps.forEach(act);
  const steps = crowded();
  reset(); apply(steps); const one = strokes();
  reset(); apply(steps); console.assert(one === strokes(), '같은 행동인데 획이 다름');
  reset(); apply(steps.slice(0, 40));
  const before = [...$('strokes').children].map((g) => [g, g.outerHTML]);
  apply(steps.slice(40));
  console.assert(before.every(([g, html], i) => $('strokes').children[i] === g && g.outerHTML === html), '이미 그린 획이 바뀜');
  let ok = one.length > 0;
  for (const title of ['물체는 왜 떨어질까?', '빽빽한 나무 시험', '리만 가설', '가', '달']) {
    const s = shape(title), limbs = [...s.boughs, ...s.roots];
    const all = [...s.trunk, ...limbs.flatMap((l) => [...l.P, ...Array.from({ length: 20 }, (_, i) => twigAt(s.R, l, i).b)])];
    const out = all.filter((p) => p.x < 130 || p.x > 670 || p.y < 40 || p.y > 745);
    if (out.length) { ok = false; console.assert(false, `${title}: 종이 밖 점 ${out.length}개`); }
    for (const group of [s.boughs, s.roots]) {
      group.forEach((a, i) => group.slice(i + 1).forEach((b) => {
        const near = Math.min(...a.P.slice(2).flatMap((p) => b.P.slice(2).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
        if (near < 22) { ok = false; console.assert(false, `${title}: ${a.key}-${b.key} ${f(near)}`); }
      }));
    }
  }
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
$('other').onclick = () => { const note = current(); note.ask++; question(note); $('write').focus(); };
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
if (location.search.includes('fill100')) document.querySelector('.tools').prepend(el('button', { type: 'button', onclick: () => play(crowded()) }, '빽빽하게'));
