(function () {
  'use strict';
  const A = window.SilvaArt, DATA = window.SILVA;
  const $ = s => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, props, ns) => {
    const e = ns ? document.createElementNS(ns, name) : document.createElement(name);
    for (const [k, v] of Object.entries(props || {})) k === 'text' ? e.textContent = v : e.setAttribute(k, v);
    return e;
  };

  const scene = $('#scene'), mini = $('#mini'), full = $('#full'), tip = $('#tip'), rootTip = $('#root-tip');
  const toc = $('#toc'), tocBtn = $('#toc-btn'), dialog = $('#root-view');
  let state = { garden: 'science', stage: 'much' }, drawn = null, miniRoot = null, opener = null;

  const gardenOf = id => DATA.gardens.find(g => g.id === id) || DATA.gardens[0];
  const placeOfTree = title => {
    for (const g of DATA.gardens) for (const z of g.zones) if (z.trees.some(t => t.title === title)) return { g, z };
  };
  const fragmentsFor = stage => DATA.fragments.filter(f => stage === 'much' || f.early);
  const yearText = y => y < 0 ? '기원전 ' + -y + '년' : y + '년';

  function readHash() {
    const [g, s] = location.hash.slice(1).split('/');
    state = { garden: gardenOf(g).id, stage: s === 'little' ? 'little' : 'much' };
  }
  function go(next) {
    const s = Object.assign({}, state, next);
    location.hash = s.garden + '/' + s.stage;
  }

  /* ───── 정원 ───── */
  function render() {
    const t0 = performance.now();
    const garden = gardenOf(state.garden);
    document.documentElement.dataset.garden = garden.id;
    hideTip();
    drawn = A.drawScene(garden, state.stage);
    scene.innerHTML = drawn.svg;
    scene.setAttribute('aria-label', garden.name + ' 정원');
    scene.querySelectorAll('a.tree').forEach(a => {
      const t = drawn.trees.find(x => x.index === +a.dataset.i);
      a.setAttribute('aria-label', t.title + ', ' + t.zone);
      a.addEventListener('pointerenter', () => showTree(a, t, false));
      a.addEventListener('focus', () => showTree(a, t, true));
      a.addEventListener('pointerleave', () => { if (document.activeElement !== a) hideTree(); });
      a.addEventListener('blur', hideTree);
    });
    renderMini(garden);
    buildToc();
    document.querySelectorAll('.gardens button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === garden.id));
    document.querySelector(`input[name=stage][value=${state.stage}]`).checked = true;
    $('#brand').href = '#science/' + state.stage;
    if (dialog.open) renderFull();
    document.documentElement.dataset.ms = Math.round(performance.now() - t0);
  }

  // 고리는 맨 위 층에 그린다: 앞의 풀꽃·나무에 가리면 초점이 안 보인다
  function clearRing() { const g = scene.querySelector('.ring'); if (g) g.remove(); }
  function ring(t, focused) {
    clearRing();
    const g = el('g', { class: 'ring', transform: `translate(${t.x} ${t.y})`, 'aria-hidden': 'true' }, NS);
    scene.append(g);
    const rx = t.ringR + 8, ry = rx * .36;
    if (focused) g.append(el('ellipse', { rx: rx + 3, ry: ry + 2, style: 'stroke:var(--ink);stroke-width:2px' }, NS));
    g.append(el('ellipse', { rx, ry, style: 'stroke:#fff;stroke-width:2px' }, NS));
    if (!focused) return;
    g.firstChild.nextSibling.setAttribute('style', 'stroke:#fff;stroke-width:3px');
  }
  function showTree(a, t, focused) {
    ring(t, focused || document.activeElement === a);
    const box = a.getBoundingClientRect();
    tip.querySelector('b').textContent = t.title;
    tip.querySelector('span').textContent = t.zone;
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, box.left + box.width / 2)) + 'px';
    tip.style.top = Math.max(h + 56, box.top - 4) + scrollY + 'px';
    litTree(t.title);
  }
  function hideTip() { tip.hidden = true; }
  function hideTree() {
    clearRing();
    hideTip();
    litTree(null);
  }

  /* ───── 뿌리 축소판 ───── */
  function renderMini(garden) {
    miniRoot = A.growRoot(fragmentsFor(state.stage), 'mini');
    mini.setAttribute('viewBox', `-740 ${miniRoot.stemTop} 1480 ${Math.round(miniRoot.H + 120)}`);
    mini.innerHTML = miniRoot.svg;
    const mine = new Set();
    miniRoot.nodes.forEach(n => { if (placeOfTree(n.tree).g === garden) n.chain.forEach(i => mine.add(i)); });
    mini.querySelectorAll('.seg').forEach(s => s.classList.toggle('on', mine.has(+s.dataset.f)));
  }
  function litTree(title) {
    const lit = new Set();
    miniRoot.nodes.forEach(n => { if (n.tree === title) n.chain.forEach(i => lit.add(i)); });
    mini.querySelectorAll('.hl').forEach(p => p.classList.toggle('lit', lit.has(+p.dataset.f)));
  }

  /* ───── 뿌리 화면 ───── */
  function renderFull() {
    const root = A.growRoot(fragmentsFor(state.stage), 'full');
    // 틀은 고정: 조금 자란 뿌리는 화면에서도 작게 보인다
    const vb = { x: -800, y: -150, w: 1520, h: 1080 };
    const W = innerWidth, H = innerHeight, scale = Math.min(W / vb.w, H / vb.h), u = 1 / scale;
    full.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    full.innerHTML = root.svg;

    // 섬 밑 끝 실루엣
    const top = root.stemTop;
    const cone = el('g', { 'aria-hidden': 'true' }, NS);
    cone.append(
      el('path', { d: `M-150 -150H150C112 -126 96 -118 70 -104C52 -96 40 -76 22 ${top + 4}Q0 ${top + 16} -22 ${top + 4}C-40 -78 -58 -94 -76 -102C-100 -116 -118 -128 -150 -150Z`, fill: '#7A5236' }, NS),
      el('path', { d: 'M-118 -150C-80 -132 -30 -134 4 -128C46 -122 88 -136 118 -150Z', fill: '#9A6B45' }, NS),
      el('path', { d: 'M-52 -112C-30 -104 10 -108 44 -102C28 -92 -30 -94 -52 -112Z', fill: '#C9A877', opacity: '.7' }, NS));
    full.append(cone);

    const eraX = vb.x + vb.w / 2 - (W / 2) * u + 28 * u;
    root.eras.forEach(e => full.append(el('text', { class: 'era', x: eraX, y: e.y, 'font-size': 17 * u, 'aria-hidden': 'true', text: e.name }, NS)));

    // 끝 조각 이름: 오른쪽 → 왼쪽 → 아래 → 위, 그래도 겹치면 숨김
    const boxes = root.nodes.map(n => ({ x0: n.x - 7, x1: n.x + 7, y0: n.y - 7, y1: n.y + 7 }));
    const names = el('g', { 'aria-hidden': 'true' }, NS);
    for (const n of root.nodes.filter(n => n.tip)) {
      const w = n.label.length * 13 * u, h = 15 * u, gap = 10 * u;
      const spots = [[n.x + gap, n.y - h / 2], [n.x - gap - w, n.y - h / 2], [n.x - w / 2, n.y + gap], [n.x - w / 2, n.y - gap - h]];
      const spot = spots.find(([x, y]) => !boxes.some(b => x < b.x1 && x + w > b.x0 && y < b.y1 && y + h > b.y0));
      if (!spot) continue;
      boxes.push({ x0: spot[0], x1: spot[0] + w, y0: spot[1], y1: spot[1] + h });
      names.append(el('text', { class: 'leaf-name', x: spot[0] + w / 2, y: spot[1] + h * .8, 'text-anchor': 'middle', 'font-size': 13 * u, 'stroke-width': 3 * u, text: n.label }, NS));
    }
    full.append(names);

    // DOM 순서 = 연도 순서
    for (const n of root.nodes) {
      const { g, z } = placeOfTree(n.tree);
      const a = el('a', { href: '../mockup-v2/notebook.html', 'aria-label': `${yearText(n.year)}, ${n.title}, ${g.name} › ${z.name} › ${n.tree}` }, NS);
      a.append(el('circle', { cx: n.x, cy: n.y, r: 10 * u }, NS));
      const on = () => {
        const chain = new Set(n.chain);
        full.querySelectorAll('.hl').forEach(p => p.classList.toggle('lit', chain.has(+p.dataset.f)));
        rootTip.querySelector('b').textContent = n.title;
        rootTip.querySelector('span').textContent = `${yearText(n.year)}, ${g.name} › ${z.name} › ${n.tree}`;
        rootTip.hidden = false;
        const box = a.getBoundingClientRect(), w = rootTip.offsetWidth, h = rootTip.offsetHeight;
        rootTip.style.left = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, box.left + box.width / 2)) + 'px';
        rootTip.style.top = (box.top - h < 8 ? box.bottom + h + 6 : box.top - 6) + 'px';
      };
      const off = () => { full.querySelectorAll('.hl').forEach(p => p.classList.remove('lit')); rootTip.hidden = true; };
      a.addEventListener('pointerenter', on);
      a.addEventListener('focus', on);
      a.addEventListener('pointerleave', () => { if (document.activeElement !== a) off(); });
      a.addEventListener('blur', off);
      full.append(a);
    }
    return root;
  }
  function openRoot(from) {
    opener = from;
    rootTip.hidden = true;
    renderFull();
    dialog.showModal();
    $('#root-close').focus();
  }

  /* ───── 목차 ───── */
  function buildToc() {
    toc.textContent = '';
    for (const g of DATA.gardens) {
      const here = g.id === state.garden;
      const gd = el('details', { class: 'g' });
      gd.open = here;
      const gs = el('summary'), gb = el('button', { type: 'button', 'aria-current': here, text: g.name });
      gb.addEventListener('click', e => {
        e.preventDefault();
        if (here) { gd.open = !gd.open; return; }
        go({ garden: g.id });
        // 해시 변경 뒤 다시 만든 목차에서 초점을 잇는다
        addEventListener('hashchange', () => toc.querySelector('[aria-current=true]').focus(), { once: true });
      });
      gs.append(gb); gd.append(gs);
      for (const z of g.zones) {
        const zd = el('details', { class: 'z' });
        zd.open = here;
        const zs = el('summary');
        const mark = el('svg', { width: 10, height: 10, viewBox: '0 0 10 10', 'aria-hidden': 'true' }, NS);
        mark.append(el('path', { d: 'M1 9C0 3 4 0 9 1C10 6 7 10 1 9Z', fill: A.SPECIES[z.species].mid }, NS));
        zs.append(mark, z.name); zd.append(zs);
        for (const t of z.trees.filter(t => state.stage === 'much' || !t.much)) {
          const td = el('details', { class: 't' }), ts = el('summary');
          const link = el('a', { href: '../mockup-v2/board.html', text: t.title });
          if (here) {
            const on = () => ring(drawn.trees.find(x => x.title === t.title), true);
            const off = clearRing;
            link.addEventListener('pointerenter', on); link.addEventListener('focus', on);
            link.addEventListener('pointerleave', off); link.addEventListener('blur', off);
          }
          ts.append(link); td.append(ts, branchList(A.parseBranches(t.branches, state.stage)));
          zd.append(td);
        }
        gd.append(zd);
      }
      toc.append(gd);
    }
  }
  function branchList(nodes) {
    const ul = el('ul');
    for (const n of nodes) {
      const li = el('li'), a = el('a', { href: '../mockup-v2/notebook.html' });
      if (n.empty) a.className = 'empty';
      if (n.bent) {
        a.className = 'bent';
        const svg = el('svg', { width: 12, height: 10, viewBox: '0 0 12 10', 'aria-hidden': 'true' }, NS);
        svg.append(el('path', { d: 'M1 2L6 7L11 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }, NS));
        a.append(svg, el('span', { class: 'sr', text: '어긋난 가지 ' }));
      }
      a.append(n.title);
      li.append(a);
      if (n.children.length) li.append(branchList(n.children));
      ul.append(li);
    }
    return ul;
  }
  function setToc(open) {
    toc.hidden = !open;
    tocBtn.setAttribute('aria-expanded', open);
    if (open) toc.querySelector('button, summary, a').focus();
  }

  /* ───── 연결 ───── */
  tocBtn.addEventListener('click', () => { setToc(toc.hidden); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !toc.hidden && !dialog.open) { setToc(false); tocBtn.focus(); }
  });
  // DOM에서 목차는 머리줄 뒤에 있다: 목차 버튼에서 Tab 하면 열린 패널로
  tocBtn.addEventListener('keydown', e => {
    if (e.key === 'Tab' && !e.shiftKey && !toc.hidden) { e.preventDefault(); toc.querySelector('button, summary, a').focus(); }
  });
  document.querySelectorAll('.gardens button').forEach(b => b.addEventListener('click', () => go({ garden: b.dataset.g })));
  document.querySelectorAll('input[name=stage]').forEach(i => i.addEventListener('change', () => go({ stage: i.value })));
  $('#seed').addEventListener('submit', e => e.preventDefault());
  $('#root-btn').addEventListener('click', e => openRoot(e.currentTarget));
  $('#root-mini').addEventListener('click', e => openRoot(e.currentTarget));
  $('#root-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (opener) opener.focus(); });
  addEventListener('resize', () => { if (dialog.open) renderFull(); hideTip(); });
  addEventListener('hashchange', () => {
    if (location.hash === '#scene') return;
    readHash(); render();
  });

  readHash();
  render();

  /* ───── 자체 확인: index.html?check ───── */
  if (new URLSearchParams(location.search).has('check')) {
    let ok = true;
    const check = (cond, msg) => { console.assert(cond, msg); if (!cond) ok = false; };
    for (const g of DATA.gardens) {
      const little = A.drawScene(g, 'little'), much = A.drawScene(g, 'much');
      for (const [stage, one] of [['little', little], ['much', much]]) {
        check(A.drawScene(g, stage).svg === one.svg, `${g.id}/${stage}: 두 번 그린 문자열이 다름`);
        for (const t of one.trees) {
          const marks = (t.svg.match(/class="b4?"/g) || []).length;
          const deep = (t.svg.match(/class="b4"/g) || []).length;
          // 4단 가지는 한 경로에 모인다
          const four = (t.svg.match(/<path d="([^"]*)"[^>]*class="b4"/) || [, ''])[1].split('M').length - 1;
          const total = marks - deep + Math.max(0, four);
          check(total === t.N, `${t.title}: 가지 표식 ${total} / 가지 ${t.N}`);
        }
      }
      for (const t of little.trees) {
        const m = much.trees.find(x => x.title === t.title);
        check(m && m.x === t.x && m.y === t.y, `${t.title}: 자리가 바뀜`);
      }
    }
    for (const stage of ['little', 'much']) {
      for (const n of A.growRoot(fragmentsFor(stage), 'full').nodes) check(n.parentYear === null || n.parentYear <= n.year, `${n.title}: 부모가 더 최근`);
    }
    const a = A.growRoot(fragmentsFor('little'), 'full'), b = A.growRoot(fragmentsFor('much'), 'full');
    check(b.spread >= a.spread * 1.6 && b.rootW > a.rootW, `뿌리 폭 ${a.spread} → ${b.spread}`);
    console.log(ok ? 'check ok' : 'check failed');
    document.documentElement.dataset.check = ok ? 'ok' : 'failed';
  }
})();
