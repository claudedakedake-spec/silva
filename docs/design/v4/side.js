// 판·필기장의 왼쪽 칸: 숲의 그 나무, 풀 둔덕, 연필 갈래 발췌. 글자는 textContent로만 넣는다.
(function () {
  'use strict';
  const A = window.SilvaArt, DATA = window.SILVA, Root = window.SilvaRoot;
  const $ = s => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, props, ns) => {
    const e = ns ? document.createElementNS(ns, name) : document.createElement(name);
    for (const [k, v] of Object.entries(props || {})) k === 'text' ? e.textContent = v : e.setAttribute(k, v);
    return e;
  };
  const TITLE = '사과는 왜 떨어질까', MARK = '지구가 사과를 당긴다/질량이 있으면 서로 당긴다';
  const writing = document.body.classList.contains('note-page');
  let stage = 'much';

  // 숲(drawScene)이 이 나무에 주는 것과 똑같은 인자
  function treeFor(s, mark) {
    const { g, z } = DATA.placeOf(TITLE), p = A.PRESETS[g.preset];
    const branches = z.trees.find(t => t.title === TITLE).branches;
    const nodes = A.parseBranches(branches, s === 'little' ? 'little' : 'much');
    return A.growTree({ title: TITLE, species: z.species, nodes, garden: g.id, light: p.light, rim: p.rim, stone: p.stone, mark });
  }

  function drawTree() {
    const t = treeFor(stage, writing ? MARK : undefined);
    const tree = $('.branch-tree');
    tree.innerHTML = t.svg; // 사용자 글자가 없는 그림 문자열
    // 가지가 한쪽으로 쏠리므로 실제 그림 크기로 맞춘다 (줄기는 둔덕 가운데에)
    const b = tree.getBBox(), w = 2 * Math.max(-b.x, b.x + b.width) + 12, h = Math.max(8, b.y + b.height) - b.y + 8;
    tree.setAttribute('viewBox', `${-w / 2} ${b.y - 8} ${w} ${h}`);

    // 나무가 떠 보이지 않을 만큼의 흙 둔덕: 숲의 풀색
    const p = A.PRESETS.science, k = Math.min(248 / w, 240 / h), half = Math.min(122, t.W * .45 * k), m = 124;
    let blades = '';
    const r = A.rng(A.hash(TITLE + 'mound'));
    for (let x = m - half * .85; x < m + half * .85; x += 7 + r() * 7) {
      const y = 12 + r() * 1.5;
      blades += `M${(x - 2.5).toFixed(1)} ${y.toFixed(1)}q2 ${(2 + r() * 4).toFixed(1)} ${(r() * 3).toFixed(1)} ${(3 + r() * 3).toFixed(1)}q0 -4 2.5 -${(3 + r() * 3).toFixed(1)}Z`;
    }
    $('.surface').innerHTML =
      `<path d="M${m - half} 13C${m - half * .6} 1 ${m + half * .6} 1 ${m + half} 13C${m + half * .5} 15 ${m - half * .5} 15 ${m - half} 13Z" fill="${p.grass}"/>` +
      `<ellipse cx="${m - half * .22}" cy="7.5" rx="${half * .38}" ry="2.4" fill="${p.grassLight}"/>` +
      `<path d="${blades}" fill="${p.grassEdge}"/>`;
  }

  const stroked = (cls, viewBox, d) => {
    const s = el('svg', { class: cls, viewBox, 'aria-hidden': 'true' }, NS);
    s.append(el('path', { d }, NS));
    return s;
  };

  function drawRoots() {
    const root = Root.growPaperRoot(DATA.fragmentsFor(stage), { latest: DATA.latest[stage] });
    const mine = root.nodes.filter(n => n.tree === TITLE); // 연도 순
    const ground = $('.ground'), list = el('ol');
    ground.textContent = '';
    mine.forEach((n, i) => {
      const li = el('li', n.mine ? { class: 'mine' } : {});
      li.append(stroked('rootlet', '0 0 28 24', n.mine ? 'M2 3q14 0 22 8M2 3q10 6 12 18M2 3q16 -4 24 0' : 'M2 3q9 0 14 5M2 3q6 4 7 11M2 3q10 -3 15 0'));
      const when = el('div', { class: 'when', text: DATA.yearText(n.year) });
      if (n.leaf) {
        const name = { withered: '시든 잎', faded: '바랜 잎', curled: '말린 새잎' }[n.leaf];
        when.append(el('span', { class: 'leaf ' + n.leaf, role: 'img', 'aria-label': name, title: name }));
      }
      li.append(when, el('span', { class: 'title', text: n.mine || n.title }), el('span', { class: 'sr', text: n.mine ? ', 내 말로 적음' : ', 아직' }));
      const from = i === 0 && root.nodes.find(x => x.id === n.parent);
      if (from && from.tree !== TITLE) {
        const other = el('div', { class: 'other-root', text: from.label + '에서 이어짐' });
        other.append(stroked('', '0 0 120 12', 'M120 1C92 0 76 11 44 9S12 5 0 10'));
        li.append(other);
      }
      list.append(li);
    });
    ground.append(
      // 줄기에서 왼쪽 원뿌리 자리로
      stroked('taproot', '0 0 272 30', 'M135 0C134 18 26 8 24.5 30M139 0C139 22 29 12 28 30'),
      list,
      stroked('tassel', '0 0 52 24', 'M24.5 0q-2 11 -11 18M24.6 0q1 12 -1 23M28 0q4 10 13 17'),
      el('a', { class: 'to-roots', href: `roots.html#${stage}/${encodeURIComponent(mine[mine.length - 1].id)}`, text: '뿌리에서 이 갈래 보기' }));
  }

  function render() {
    stage = DATA.stageOf(location.hash.slice(1));
    drawTree();
    drawRoots();
    document.querySelectorAll('a[href]').forEach(a => {
      const file = a.getAttribute('href').split('#')[0];
      if (file === 'index.html') a.setAttribute('href', 'index.html#science/' + stage);
      if (file === 'board.html' || file === 'notebook.html') a.setAttribute('href', file + '#' + stage);
    });
    document.querySelector(`input[name=stage][value=${stage}]`).checked = true;
  }

  document.querySelectorAll('input[name=stage]').forEach(i => i.addEventListener('change', () => { location.hash = i.value; }));
  addEventListener('hashchange', () => { if (location.hash !== '#main') render(); });
  render();

  /* ───── 자체 확인: board.html?check ───── */
  if (new URLSearchParams(location.search).has('check')) {
    let ok = true;
    const { g } = DATA.placeOf(TITLE);
    for (const s of ['little', 'much']) {
      const forest = A.drawScene(g, s).trees.find(t => t.title === TITLE);
      const same = forest.svg === treeFor(s).svg;
      console.assert(same, s + ': 판의 나무와 숲의 나무가 다름');
      ok = ok && same;
    }
    console.log(ok ? 'check ok' : 'check failed');
    document.documentElement.dataset.check = ok ? 'ok' : 'failed';
  }
})();
