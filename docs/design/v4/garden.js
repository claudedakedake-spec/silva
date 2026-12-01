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

  const scene = $('#scene'), tip = $('#tip');
  const toc = $('#toc'), tocBtn = $('#toc-btn');
  let state = { garden: 'science', stage: 'much' }, drawn = null;
  const artStage = () => state.stage === 'little' ? 'little' : 'much'; // 숲은 '새 조각'을 많이 자람으로 그린다

  const gardenOf = id => DATA.gardens.find(g => g.id === id) || DATA.gardens[0];
  function readHash() {
    const [g, s] = location.hash.slice(1).split('/');
    state = { garden: gardenOf(g).id, stage: DATA.stageOf(s) };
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
    drawn = A.drawScene(garden, artStage());
    scene.innerHTML = drawn.svg;
    scene.setAttribute('aria-label', garden.name + ' 정원');
    scene.querySelectorAll('a.tree').forEach(a => {
      const t = drawn.trees.find(x => x.index === +a.dataset.i);
      a.setAttribute('aria-label', t.title + ', ' + t.zone);
      a.setAttribute('href', 'board.html#' + state.stage);
      a.addEventListener('pointerenter', () => showTree(a, t, false));
      a.addEventListener('focus', () => showTree(a, t, true));
      a.addEventListener('pointerleave', () => { if (document.activeElement !== a) hideTree(); });
      a.addEventListener('blur', hideTree);
    });
    buildToc();
    document.querySelectorAll('.gardens button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === garden.id));
    document.querySelector(`input[name=stage][value=${state.stage}]`).checked = true;
    $('#brand').href = '#science/' + state.stage;
    $('#to-forest').href = '#' + state.garden + '/' + state.stage;
    $('#to-roots').href = 'roots.html#' + state.stage;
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
  }
  function hideTip() { tip.hidden = true; }
  function hideTree() {
    clearRing();
    hideTip();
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
        for (const t of z.trees.filter(t => artStage() === 'much' || !t.much)) {
          const td = el('details', { class: 't' }), ts = el('summary');
          const link = el('a', { href: 'board.html#' + state.stage, text: t.title });
          if (here) {
            const on = () => ring(drawn.trees.find(x => x.title === t.title), true);
            const off = clearRing;
            link.addEventListener('pointerenter', on); link.addEventListener('focus', on);
            link.addEventListener('pointerleave', off); link.addEventListener('blur', off);
          }
          ts.append(link); td.append(ts, branchList(A.parseBranches(t.branches, artStage())));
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
      const li = el('li'), a = el('a', { href: 'notebook.html#' + state.stage });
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
    if (e.key === 'Escape' && !toc.hidden) { setToc(false); tocBtn.focus(); }
  });
  // DOM에서 목차는 머리줄 뒤에 있다: 목차 버튼에서 Tab 하면 열린 패널로
  tocBtn.addEventListener('keydown', e => {
    if (e.key === 'Tab' && !e.shiftKey && !toc.hidden) { e.preventDefault(); toc.querySelector('button, summary, a').focus(); }
  });
  document.querySelectorAll('.gardens button').forEach(b => b.addEventListener('click', () => go({ garden: b.dataset.g })));
  document.querySelectorAll('input[name=stage]').forEach(i => i.addEventListener('change', () => go({ stage: i.value })));
  $('#seed').addEventListener('submit', e => e.preventDefault());
  addEventListener('resize', hideTip);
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
    console.log(ok ? 'check ok' : 'check failed');
    document.documentElement.dataset.check = ok ? 'ok' : 'failed';
  }
})();
