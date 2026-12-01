(function () {
  'use strict';
  const DATA = window.SILVA, Root = window.SilvaRoot;
  const $ = s => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, props, ns) => {
    const e = ns ? document.createElementNS(ns, name) : document.createElement(name);
    for (const [k, v] of Object.entries(props || {})) k === 'text' ? e.textContent = v : e.setAttribute(k, v);
    return e;
  };
  const svgEl = (name, props) => el(name, props, NS);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = $('#root'), story = $('#story'), tip = $('#tip');
  const VB = { x: -600, y: -70, w: 1200, h: 1150 };
  let stage = 'much', selected = null, root = null, strand = [], layer = {};

  const node = id => root.nodes.find(n => n.id === id);
  const unit = () => { const b = svg.getBoundingClientRect(); return 1 / (Math.min(b.width / VB.w, b.height / VB.h) || 1); };

  function readHash() {
    const [s, id] = location.hash.slice(1).split('/');
    let want = '';
    try { want = decodeURIComponent(id || ''); } catch (e) { /* 깨진 주소는 최근 조각으로 */ }
    return { stage: DATA.stageOf(s), id: want };
  }
  const writeHash = () => history.replaceState(null, '', '#' + stage + '/' + encodeURIComponent(selected));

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
    svg.innerHTML = '';
    const art = svgEl('g', { 'aria-hidden': 'true' });
    art.innerHTML = root.svg; // 사용자 글자가 없는 그림 문자열
    if (animate && !calm.matches) art.querySelectorAll('.fresh').forEach(p => {
      p.style.setProperty('--len', root.freshLen);
      p.style.strokeDasharray = root.freshLen;
    });
    else art.querySelectorAll('.fresh').forEach(p => p.style.animation = 'none');

    const eraX = VB.x + VB.w / 2 - box.width / 2 * u + 8 * u;
    root.eras.forEach((e, i) => art.append(svgEl('text', { class: 'era', x: eraX, y: i ? e.y : e.y - 10, 'font-size': 17 * u, 'stroke-width': 4 * u, text: e.name })));

    const lines = svgEl('g', { 'aria-hidden': 'true' });
    for (const n of root.nodes) {
      const p = svgEl('path', { class: 'hit-line', d: n.d });
      p.addEventListener('click', e => select(nearest(e, n.id)));
      lines.append(p);
    }
    layer = { ink: svgEl('g', { 'aria-hidden': 'true' }), names: svgEl('g', { 'aria-hidden': 'true' }), hover: svgEl('g', { 'aria-hidden': 'true' }) };
    svg.append(art, layer.ink, lines, layer.names);

    const r = 12 * u;
    const hitOn = (parent, n) => {
      const c = svgEl('circle', { class: 'hit', cx: n.x, cy: n.y, r });
      parent.append(c);
      parent.addEventListener('click', e => select(nearest(e, n.id)));
      parent.addEventListener('pointermove', e => point(nearest(e, n.id)));
      parent.addEventListener('pointerleave', unpoint);
    };
    for (const n of root.nodes.filter(n => !n.tip)) {
      const g = svgEl('g', { 'aria-hidden': 'true', 'data-id': n.id });
      hitOn(g, n); svg.append(g);
    }
    // DOM 순서 = 끝 조각의 x 순서
    for (const n of root.nodes.filter(n => n.tip).sort((a, b) => a.x - b.x)) {
      const place = DATA.placeOf(n.tree);
      const g = svgEl('g', { role: 'radio', tabindex: -1, 'aria-checked': 'false', 'data-id': n.id, 'aria-label': `${n.tree} 갈래, 끝: ${DATA.yearText(n.year)} ${n.label}`, 'data-garden': place.g.id });
      hitOn(g, n);
      g.addEventListener('focus', () => { if (g.matches(':focus-visible')) point(n.id); });
      g.addEventListener('blur', unpoint);
      svg.append(g);
    }
    svg.append(layer.hover);
  }

  function drawInk() {
    const u = unit();
    layer.ink.textContent = '';
    for (const n of strand) {
      const w = Math.max(2, Math.min(4.4, 1.4 + .6 * Math.sqrt(n.sub)));
      layer.ink.append(svgEl('path', { class: 'strand', d: n.d, 'stroke-width': w }));
    }
    const marks = svgEl('g', { class: 'marks' });
    for (const n of strand) {
      marks.append(n.mine
        ? svgEl('circle', { class: 'dot', cx: n.x, cy: n.y, r: 4.2, fill: 'var(--ink)' })
        : svgEl('circle', { class: 'dot', cx: n.x, cy: n.y, r: 5.2, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.6 }));
    }
    const now = node(selected);
    for (const [color, w] of [['var(--paper)', 3.5], ['var(--ink)', 1.5]])
      marks.append(svgEl('circle', { cx: now.x, cy: now.y, r: color === 'var(--ink)' ? 10 : 9, fill: 'none', stroke: color, 'stroke-width': w * Math.max(1, u * .8) }));
    layer.ink.append(marks);
    drawNames(u);

    const end = strand[strand.length - 1].id;
    svg.querySelectorAll('[role=radio]').forEach(g => {
      const on = g.dataset.id === end;
      g.setAttribute('aria-checked', on);
      g.setAttribute('tabindex', on ? 0 : -1);
    });
  }

  // 끝 이름: 오른쪽 → 왼쪽 → 아래 → 위, 그래도 겹치면 숨김. 고른 조각의 이름은 늘 보인다
  function drawNames(u) {
    layer.names.textContent = '';
    const boxes = root.nodes.map(n => ({ x0: n.x - 5, x1: n.x + 5, y0: n.y - 5, y1: n.y + 5 }));
    boxes.push({ x0: -110, x1: 110, y0: -30, y1: 8 });
    const list = [node(selected), ...root.nodes.filter(n => n.tip && n.id !== selected)];
    const half = svg.getBoundingClientRect().width / 2 * u, mid = VB.x + VB.w / 2;
    list.forEach((n, i) => {
      const w = [...n.label].reduce((s, c) => s + (c === ' ' ? .35 : 1), 0) * 13 * u, h = 16 * u, gap = 11 * u;
      const spots = [[n.x + gap, n.y - h / 2], [n.x - gap - w, n.y - h / 2], [n.x - w / 2, n.y + 26], [n.x - w / 2, n.y - gap - h]];
      let spot = spots.find(([x, y]) => x > mid - half && x + w < mid + half && !boxes.some(b => x < b.x1 && x + w > b.x0 && y < b.y1 && y + h > b.y0));
      if (!spot && i === 0) spot = spots[n.x > 0 ? 1 : 0];
      if (!spot) return;
      boxes.push({ x0: spot[0], x1: spot[0] + w, y0: spot[1], y1: spot[1] + h });
      const cx = spot[0] + w / 2, cy = spot[1] + h * .78, tilt = (window.SilvaArt.hash(n.id) % 5) - 2;
      layer.names.append(svgEl('text', { class: n.id === selected ? 'name on' : 'name', x: cx, y: cy, 'text-anchor': 'middle', 'font-size': 13 * u, 'stroke-width': 4 * u, transform: `rotate(${tilt} ${cx} ${cy})`, text: n.label }));
    });
  }

  /* 올림: 흰 고리와 꼬리표 */
  function point(id) {
    const n = node(id), dot = svg.querySelector(`[data-id="${CSS.escape(id)}"] .hit`);
    layer.hover.textContent = '';
    layer.hover.append(svgEl('circle', { class: 'hover', cx: n.x, cy: n.y, r: 11 }));
    tip.querySelector('b').textContent = n.label;
    tip.querySelector('span').textContent = `${DATA.yearText(n.year)}, ${n.tree}`;
    tip.hidden = false;
    const box = dot.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const cx = box.left + box.width / 2;
    tip.style.left = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, cx)) + 'px';
    tip.style.top = (box.top - h < 60 ? box.bottom + h + 4 : box.top - 2) + 'px';
  }
  function unpoint() { layer.hover.textContent = ''; tip.hidden = true; }

  /* ───── 갈래의 이야기 ───── */
  function drawStory() {
    story.textContent = '';
    const end = strand[strand.length - 1], { g, z } = DATA.placeOf(end.tree);
    const h1 = el('h1', { id: 'story-title' });
    h1.append(el('a', { href: 'board.html#' + stage, text: end.tree }));
    const head = el('header', { class: 'head' });
    head.append(h1, el('p', { class: 'where', text: `${g.name} › ${z.name}` }));
    story.append(head);
    let era = -1, list = null;
    strand.forEach((n, i) => {
      if (Root.eraOf(n.year) !== era) {
        era = Root.eraOf(n.year);
        list = el('ol');
        story.append(el('h2', i ? { class: 'inside', text: Root.ERAS[era] } : { text: Root.ERAS[era] }), list);
      }
      const li = el('li', { class: [n.mine ? 'mine' : '', i ? '' : 'start', i === strand.length - 1 ? 'end' : ''].join(' ').trim(), 'data-id': n.id });
      if (n.id === selected) li.setAttribute('aria-current', 'true');
      const a = el('a', { href: 'notebook.html#' + stage });
      const when = el('span', { class: 'when' });
      when.append(el('span', { class: 'year', text: DATA.yearText(n.year) }));
      if (n.leaf) {
        const names = { withered: '시든 잎', faded: '바랜 잎', curled: '말린 새잎' };
        when.append(el('span', { class: 'leaf ' + n.leaf, 'aria-hidden': 'true', title: names[n.leaf] }), el('span', { class: 'sr', text: names[n.leaf] }));
      }
      if (n.tree !== end.tree) when.append(el('span', { class: 'tree', text: n.tree }));
      a.append(when, el('span', { class: n.mine ? 'say' : 'say blank', text: n.mine || n.title }));
      if (!n.mine) a.append(el('span', { class: 'sr', text: ', 아직 내 말로 적지 않음' }));
      a.addEventListener('pointerenter', () => point(n.id));
      a.addEventListener('focus', () => point(n.id));
      a.addEventListener('pointerleave', () => { if (document.activeElement !== a) unpoint(); });
      a.addEventListener('blur', unpoint);
      li.append(a); list.append(li);
    });
  }
  // 노트 안에서만 움직인다 (한 열일 때 쪽 전체가 튀지 않게)
  function center(smoothly) {
    const li = story.querySelector('[aria-current]'), a = li.getBoundingClientRect(), b = story.getBoundingClientRect();
    story.scrollTo({ top: story.scrollTop + a.top + a.height / 2 - b.top - b.height / 2, behavior: smoothly && !calm.matches ? 'smooth' : 'auto' });
  }

  function select(id, smoothly = true) {
    selected = id;
    strand = Root.strandOf(root.nodes, id);
    unpoint();
    drawInk(); drawStory(); writeHash(); center(smoothly);
  }

  function render() {
    const h = readHash();
    stage = h.stage;
    root = Root.growPaperRoot(DATA.fragmentsFor(stage), { latest: DATA.latest[stage] });
    drawRoot(true);
    select(node(h.id) ? h.id : DATA.latest[stage], false);
    document.querySelector(`input[name=stage][value=${stage}]`).checked = true;
    $('#brand').href = $('#to-forest').href = 'index.html#science/' + stage;
    $('#to-roots').href = 'roots.html#' + stage;
  }

  svg.addEventListener('keydown', e => {
    const radios = [...svg.querySelectorAll('[role=radio]')], i = radios.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: radios.length - 1, ' ': i, Enter: i }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const g = radios[(to + radios.length) % radios.length];
    select(g.dataset.id);
    g.focus();
    point(g.dataset.id);
  });
  document.querySelectorAll('input[name=stage]').forEach(i => i.addEventListener('change', () => { location.hash = i.value; }));
  addEventListener('hashchange', () => { if (location.hash !== '#story') render(); });
  addEventListener('resize', () => { drawRoot(false); drawInk(); unpoint(); });
  story.addEventListener('scroll', () => { if (!story.contains(document.activeElement)) unpoint(); });

  render();

  /* ───── 자체 확인: roots.html?check ───── */
  if (new URLSearchParams(location.search).has('check')) {
    let ok = true;
    const check = (cond, msg) => { console.assert(cond, msg); if (!cond) ok = false; };
    const grow = s => Root.growPaperRoot(DATA.fragmentsFor(s), { latest: DATA.latest[s] });
    const all = {};
    for (const s of ['little', 'much', 'new']) {
      const one = all[s] = grow(s), by = new Map(one.nodes.map(n => [n.id, n]));
      check(grow(s).svg === one.svg, s + ': 두 번 그린 문자열이 다름');
      for (const n of one.nodes) {
        if (n.parent !== null) check(by.get(n.parent).year <= n.year, n.id + ': 부모가 더 최근');
        const line = Root.strandOf(one.nodes, n.id);
        check(line[0].parent === null && line.every((m, i) => !i || line[i - 1].year <= m.year && m.parent === line[i - 1].id), n.id + ': 갈래 순서');
      }
    }
    for (const n of all.much.nodes) {
      const m = all.new.nodes.find(x => x.id === n.id);
      check(m && m.x === n.x && m.y === n.y, n.id + ': 새 조각에서 자리가 바뀜');
    }
    for (const n of all.little.nodes) {
      const m = all.much.nodes.find(x => x.id === n.id);
      check(m && Math.abs(m.x / m.half - n.x / n.half) < 1e-9 && m.y === n.y, n.id + ': 조금 자람의 방향이 다름');
    }
    check(story.querySelectorAll('li').length === strand.length, '이야기 줄 수');
    console.log(ok ? 'check ok' : 'check failed');
    document.documentElement.dataset.check = ok ? 'ok' : 'failed';
  }
})();
