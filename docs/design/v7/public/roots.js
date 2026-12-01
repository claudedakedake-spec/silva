// 뿌리 화면: 왼쪽에 연필 뿌리 전체, 오른쪽에 고른 갈래의 이야기. docs/design/v4/roots.js 를 옮긴 것.
// 사용자와 AI의 글은 textContent 로만 넣는다. innerHTML 에는 paper-root.js 의 그림 문자열만 넣는다.
import { hash } from './art.js';
import { rootInput, zoneOf } from './kinds.js';
import { crowd, eraOf, ERAS, growPaperRoot, nameSpots, nameWidth, overlaps, strandOf, taken } from './paper-root.js';

const VB = { x: -600, y: -70, w: 1200, h: 1150 };
const CROWD_UNIT = 1.7; // 1366×768 의 뿌리 종이 배율. 창 크기에 따라 AI 호출이 달라지지 않게 고정한다.
const LEAF_NAME = { withered: '시든 잎', faded: '바랜 잎', curled: '말린 새잎' };

export function rootsScreen({ state, id, el: make, api }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const attr = (node, attrs) => {
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  const el = (tag, attrs = {}, ...children) => attr(make(tag, {}, ...children), attrs);
  const svgEl = (tag, attrs = {}, text) => {
    const node = attr(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs);
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const svg = svgEl('svg', { id: 'root', viewBox: `${VB.x} ${VB.y} ${VB.w} ${VB.h}`, preserveAspectRatio: 'xMidYMid meet' });
  const story = el('section', { class: 'story', id: 'main', tabindex: '-1', 'aria-labelledby': 'story-title' });
  const tip = el('div', { class: 'tip', 'aria-hidden': 'true', hidden: '' }, el('b'), el('span'));
  let root, strand = [], selected = null, layer = null, groups = [];
  let pieces, sprouts;

  function load(next) {
    state = next;
    pieces = new Map(state.roots.map((r) => [r.id, r]));
    sprouts = new Map(state.sprouts.map((s) => [s.id, s]));
    const { fragments, options } = rootInput(state);
    root = growPaperRoot(fragments, options);
    // 몰려 있고 큰 이름을 지어 둔 묶음만 하나로 보인다.
    const names = new Map(state.rootNames.map((g) => [g.key, g.name]));
    groups = crowd(root.nodes, CROWD_UNIT).map((ids) => ({ ids, name: names.get(ids.join(',')) })).filter((g) => g.name);
    return options.latest;
  }

  const node = (n) => root.nodes.find((x) => x.id === n);
  const unit = () => { const b = svg.getBoundingClientRect(); return 1 / (Math.min(b.width / VB.w, b.height / VB.h) || 1); };
  const sproutOf = (n) => sprouts.get(pieces.get(n.id).sprout_id);
  const yearOf = (n) => pieces.get(n.id).label;
  const whereOf = (sprout) => {
    const garden = state.gardens.find((g) => g.id === sprout.garden_id).name;
    return `${garden} › ${zoneOf(garden, sprout.zone).name}`;
  };

  // 맞힘 원(지름 24px)이 겹치는 마디가 있어, 실제로는 포인터에 가장 가까운 점을 고른다
  function nearest(e, fallback) {
    if (!e.clientX && !e.clientY) return fallback;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    let best = fallback, d = 12 * unit();
    for (const n of root.nodes) { const h = Math.hypot(n.x - p.x, n.y - p.y); if (h < d) { d = h; best = n.id; } }
    return best;
  }

  /* ───── 뿌리 ───── */
  // 화면 배율에 맞춰 다시 만든다 (맞힘 원, 이름 크기)
  function drawRoot(animate) {
    const u = unit(), box = svg.getBoundingClientRect();
    svg.replaceChildren();
    const art = svgEl('g', { 'aria-hidden': 'true' });
    art.innerHTML = root.svg; // 사용자 글자가 없는 그림 문자열
    for (const p of art.querySelectorAll('.fresh')) {
      if (!animate || calm.matches) p.style.animation = 'none';
      else {
        p.style.setProperty('--len', root.freshLen);
        p.style.strokeDasharray = root.freshLen;
      }
    }
    // 조각이 없으면 지표선과 잔뿌리뿐인 그림이다.
    if (!root.nodes.length) {
      attr(svg, { 'aria-hidden': 'true' });
      svg.removeAttribute('role');
      svg.append(art);
      return;
    }
    attr(svg, { role: 'radiogroup', 'aria-label': '뿌리의 갈래' });
    svg.removeAttribute('aria-hidden');

    const eraX = VB.x + VB.w / 2 - box.width / 2 * u + 8 * u;
    root.eras.forEach((e, i) => art.append(svgEl('text', { class: 'era', x: eraX, y: i ? e.y : e.y - 10, 'font-size': 17 * u, 'stroke-width': 4 * u }, e.name)));

    const lines = svgEl('g', { 'aria-hidden': 'true' });
    for (const n of root.nodes) {
      const p = svgEl('path', { class: 'hit-line', d: n.d });
      p.addEventListener('click', (e) => select(nearest(e, n.id)));
      lines.append(p);
    }
    layer = { ink: svgEl('g', { 'aria-hidden': 'true' }), names: svgEl('g', { 'aria-hidden': 'true' }), groups: svgEl('g'), hover: svgEl('g', { 'aria-hidden': 'true' }) };
    svg.append(art, layer.ink, lines, layer.names);

    const hitOn = (parent, n) => {
      parent.append(svgEl('circle', { class: 'hit', cx: n.x, cy: n.y, r: 12 * u }));
      parent.addEventListener('click', (e) => select(nearest(e, n.id)));
      parent.addEventListener('pointermove', (e) => point(nearest(e, n.id)));
      parent.addEventListener('pointerleave', unpoint);
    };
    for (const n of root.nodes.filter((x) => !x.tip)) {
      const g = svgEl('g', { 'aria-hidden': 'true', 'data-id': n.id });
      hitOn(g, n);
      svg.append(g);
    }
    // DOM 순서 = 끝 조각의 x 순서
    for (const n of root.nodes.filter((x) => x.tip).sort((a, b) => a.x - b.x)) {
      const g = svgEl('g', { role: 'radio', tabindex: -1, 'aria-checked': 'false', 'data-id': n.id, 'aria-label': `${sproutOf(n).name} 갈래, 끝: ${yearOf(n)} ${n.label}` });
      hitOn(g, n);
      g.addEventListener('focus', () => { if (g.matches(':focus-visible')) point(n.id); });
      g.addEventListener('blur', unpoint);
      svg.append(g);
    }
    svg.append(layer.groups, layer.hover);
  }

  function drawInk() {
    layer.ink.replaceChildren();
    for (const n of strand) {
      const w = Math.max(2, Math.min(4.4, 1.4 + .6 * Math.sqrt(n.sub)));
      layer.ink.append(svgEl('path', { class: 'strand', d: n.d, 'stroke-width': w }));
    }
    const u = unit();
    const marks = svgEl('g', { class: 'marks' });
    for (const n of strand) {
      marks.append(n.mine
        ? svgEl('circle', { class: 'dot', cx: n.x, cy: n.y, r: 4.2, fill: 'var(--sky-700)' })
        : svgEl('circle', { class: 'dot', cx: n.x, cy: n.y, r: 5.2, fill: 'var(--paper)', stroke: 'var(--sky-700)', 'stroke-width': 1.6 }));
    }
    const now = node(selected);
    for (const [color, w] of [['var(--paper)', 3.5], ['var(--sky-700)', 1.5]]) {
      marks.append(svgEl('circle', { cx: now.x, cy: now.y, r: color === 'var(--sky-700)' ? 10 : 9, fill: 'none', stroke: color, 'stroke-width': w * Math.max(1, u * .8) }));
    }
    layer.ink.append(marks);
    drawNames(u);

    const end = String(strand.at(-1).id);
    for (const g of svg.querySelectorAll('[role=radio]')) {
      const on = g.dataset.id === end;
      attr(g, { 'aria-checked': on, tabindex: on ? 0 : -1 });
    }
  }

  // 끝 이름: 오른쪽 → 왼쪽 → 아래 → 위, 그래도 겹치면 숨김. 고른 조각의 이름은 늘 보이고,
  // 묶은 이름은 그 묶음에서 가장 많은 조각이 지나간 자리에 하나만 놓는다.
  function drawNames(u) {
    layer.names.replaceChildren();
    layer.groups.replaceChildren();
    const boxes = taken(root.nodes);
    const grouped = new Set(groups.flatMap((g) => g.ids));
    const list = [
      { n: node(selected), label: node(selected).label, must: true },
      ...groups.map((g) => ({ n: g.ids.map(node).sort((a, b) => b.sub - a.sub)[0], label: g.name, group: g, must: true })),
      ...root.nodes.filter((n) => n.tip && n.id !== selected && !grouped.has(n.id)).map((n) => ({ n, label: n.label })),
    ];
    const half = svg.getBoundingClientRect().width / 2 * u, mid = VB.x + VB.w / 2;
    for (const { n, label, group, must } of list) {
      const spots = nameSpots(n, nameWidth(label, u), u);
      const spot = spots.find((s) => s.x0 > mid - half && s.x1 < mid + half && !boxes.some((b) => overlaps(s, b)))
        || (must && spots[n.x > 0 ? 1 : 0]);
      if (!spot) continue;
      boxes.push(spot);
      const cx = (spot.x0 + spot.x1) / 2, cy = spot.y0 + (spot.y1 - spot.y0) * .78, tilt = (hash(String(n.id)) % 5) - 2;
      const text = svgEl('text', { class: group ? 'name group-name' : n.id === selected ? 'name on' : 'name', x: cx, y: cy, 'text-anchor': 'middle', 'font-size': 13 * u, 'stroke-width': 4 * u, ...(!group && { transform: `rotate(${tilt} ${cx} ${cy})` }) }, label);
      if (!group) { layer.names.append(text); continue; }
      const button = svgEl('g', { class: 'group', role: 'button', tabindex: 0, 'aria-label': `${label}: 묶은 이름, 누르면 원래 조각`, transform: `rotate(${tilt} ${cx} ${cy})` });
      button.append(
        svgEl('rect', { x: spot.x0 - 3 * u, y: spot.y0 - 3 * u, width: spot.x1 - spot.x0 + 6 * u, height: spot.y1 - spot.y0 + 8 * u }),
        text,
        svgEl('line', { x1: spot.x0, x2: spot.x1, y1: spot.y1 + 2 * u, y2: spot.y1 + 2 * u }));
      button.addEventListener('click', () => drawGroup(group));
      button.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        drawGroup(group);
      });
      layer.groups.append(button);
    }
  }

  /* 올림: 흰 고리와 꼬리표 */
  function point(pieceId) {
    const n = node(pieceId), dot = svg.querySelector(`[data-id="${pieceId}"] .hit`);
    layer.hover.replaceChildren(svgEl('circle', { class: 'hover', cx: n.x, cy: n.y, r: 11 }));
    tip.querySelector('b').textContent = n.label;
    tip.querySelector('span').textContent = `${yearOf(n)}, ${sproutOf(n).name}`;
    tip.hidden = false;
    const box = dot.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, box.left + box.width / 2))}px`;
    tip.style.top = `${box.top - h < 60 ? box.bottom + h + 4 : box.top - 2}px`;
  }
  function unpoint() { layer?.hover.replaceChildren(); tip.hidden = true; }

  /* ───── 갈래의 이야기 ───── */
  // 시대 제목 아래 조각 줄. treeName(n) 이 글을 주면 연도 옆에 나무 이름을 적는다.
  function writeLines(list, treeName) {
    let era = -1, ol = null;
    list.forEach((n, i) => {
      if (eraOf(n.year) !== era) {
        era = eraOf(n.year);
        ol = el('ol');
        story.append(el('h2', i ? { class: 'inside' } : {}, ERAS[era]), ol);
      }
      const piece = pieces.get(n.id);
      const li = el('li', { class: [n.mine ? 'mine' : '', i ? '' : 'start', i === list.length - 1 ? 'end' : ''].join(' ').trim(), 'data-id': n.id });
      if (n.id === selected) li.setAttribute('aria-current', 'true');
      const a = el('a', { href: `#/sprout/${piece.sprout_id}/${piece.branch_id}` });
      const when = el('span', { class: 'when' }, el('span', { class: 'year' }, piece.label));
      if (n.leaf) when.append(el('span', { class: `leaf ${n.leaf}`, 'aria-hidden': 'true', title: LEAF_NAME[n.leaf] }), el('span', { class: 'sr' }, LEAF_NAME[n.leaf]));
      const tree = treeName(n);
      if (tree) when.append(el('span', { class: 'tree' }, tree));
      a.append(when, el('span', { class: n.mine ? 'say' : 'say blank' }, n.mine || n.title));
      if (!n.mine) a.append(el('span', { class: 'sr' }, ', 아직 내 말로 적지 않음'));
      a.addEventListener('pointerenter', () => point(n.id));
      a.addEventListener('focus', () => point(n.id));
      a.addEventListener('pointerleave', () => { if (document.activeElement !== a) unpoint(); });
      a.addEventListener('blur', unpoint);
      li.append(a);
      ol.append(li);
    });
  }

  function drawStory() {
    const end = strand.at(-1), sprout = sproutOf(end);
    story.replaceChildren(el('header', { class: 'head' },
      el('h1', { id: 'story-title' }, el('a', { href: `#/sprout/${sprout.id}` }, sprout.name)),
      el('p', { class: 'where' }, whereOf(sprout))));
    writeLines(strand, (n) => (n.tree === end.tree ? null : sproutOf(n).name));
  }

  // 묶음 보기: 묶은 이름 아래 원래 조각을 연도순으로. 잉크 갈래는 그대로 둔다.
  function drawGroup(group) {
    unpoint();
    story.replaceChildren(el('header', { class: 'head' }, el('h1', { id: 'story-title' }, group.name)));
    writeLines(root.nodes.filter((n) => group.ids.includes(n.id)), (n) => sproutOf(n).name);
    story.scrollTop = 0;
  }

  // 노트 안에서만 움직인다 (한 열일 때 쪽 전체가 튀지 않게)
  function center(smoothly) {
    const li = story.querySelector('[aria-current]'), a = li.getBoundingClientRect(), b = story.getBoundingClientRect();
    story.scrollTo({ top: story.scrollTop + a.top + a.height / 2 - b.top - b.height / 2, behavior: smoothly && !calm.matches ? 'smooth' : 'auto' });
  }

  function select(pieceId, smoothly = true) {
    selected = pieceId;
    strand = strandOf(root.nodes, pieceId);
    unpoint();
    drawInk();
    drawStory();
    history.replaceState(null, '', `#/roots/${pieceId}`);
    center(smoothly);
  }

  svg.addEventListener('keydown', (e) => {
    const radios = [...svg.querySelectorAll('[role=radio]')], i = radios.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: radios.length - 1, ' ': i, Enter: i }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const g = radios[(to + radios.length) % radios.length];
    select(Number(g.dataset.id));
    g.focus();
    point(Number(g.dataset.id));
  });
  story.addEventListener('scroll', () => { if (!story.contains(document.activeElement)) unpoint(); });

  // 이름 없는 조각의 이름을 먼저 짓고, 그 이름으로도 몰리는 묶음의 큰 이름을 짓는다.
  // 지어 둔 것은 저장되므로 다시 열 때는 부르지 않는다. 사용자가 누른 일이 아니라서 실패는 콘솔에만 남긴다.
  async function name() {
    const ask = async (sets) => {
      await api('POST', '/api/root-names', { sets });
      const next = await api('GET', '/api/state');
      if (!svg.isConnected) return false;
      load(next);
      drawRoot(false);
      select(node(selected) ? selected : root.nodes.at(-1).id, false);
      return true;
    };
    try {
      if (root.nodes.some((n) => pieces.get(n.id).name === null) && !(await ask([]))) return;
      const stored = new Set(state.rootNames.map((g) => g.key));
      // shortcut: 40개가 넘게 한 덩어리로 몰리면 묶지 않는다. 그런 일이 생기면 시대별로 나눠 묶을 것.
      const sets = crowd(root.nodes, CROWD_UNIT).filter((s) => s.length <= 40 && !stored.has(s.join(','))).slice(0, 30);
      if (sets.length) await ask(sets);
    } catch (err) { console.warn(`뿌리 이름: ${err.message}`); }
  }

  const latest = load(state);

  function mount() {
    if (!root.nodes.length) {
      drawRoot(false);
      story.append(el('header', { class: 'head' }, el('h1', { id: 'story-title' }, '뿌리')),
        el('p', {}, '썰에서 “그래서요?”를 눌러 탐구하면 그 사건이 뿌리가 돼요.'));
      return;
    }
    drawRoot(true);
    select(node(id) ? id : latest, false);
    let size = `${svg.clientWidth}x${svg.clientHeight}`;
    new ResizeObserver(() => {
      const now = `${svg.clientWidth}x${svg.clientHeight}`;
      if (!svg.isConnected || now === size) return;
      size = now;
      unpoint();
      drawRoot(false);
      drawInk();
    }).observe(svg);
    name();
  }

  return { nodes: [make('main', { className: 'roots' }, make('div', { className: 'sheet' }, svg), story), tip], mount };
}
