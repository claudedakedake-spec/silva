// 처음 화면: 숲. docs/design/v4/garden.js 를 옮긴 것.
// 사용자와 AI의 글은 textContent 로만 넣는다. innerHTML 에는 art.js 의 그림 문자열만 넣는다.
import { drawScene, SPECIES } from './art.js';
import { gardensOf, KINDS, kindOf, sceneOf } from './kinds.js';

const LAST = 'silva:garden';
let focusNext = null; // 정원을 바꾼 뒤 초점을 이을 곳: 'button' | 'toc'

function closeToc() {
  document.querySelector('#toc').hidden = true;
  document.querySelector('#toc-btn').setAttribute('aria-expanded', 'false');
}
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !document.querySelector('#toc:not([hidden])')) return;
  closeToc();
  document.querySelector('#toc-btn').focus();
});
addEventListener('resize', () => { const tip = document.querySelector('#forest-tip'); if (tip) tip.hidden = true; });

export function forestScreen({ state, id, el: make, attr, svgEl, api, press, kept, keep }) {
  const el = (tag, attrs = {}, ...children) => attr(make(tag, {}, ...children), attrs);

  // 주소의 정원 → 마지막에 본 정원 → 가장 최근 새싹의 정원
  const gardens = gardensOf(state);
  const find = (gardenId) => gardens.find((g) => g.id === gardenId);
  const garden = find(id) || find(Number(kept(LAST))) || find(state.sprouts.at(-1)?.garden_id);
  if (garden) keep(LAST, String(garden.id));
  const name = garden?.name ?? '';
  const empty = !garden;
  document.documentElement.dataset.garden = kindOf(name).scene;

  const drawn = drawScene(sceneOf(state, name), 'much');
  const scene = svgEl('svg', { id: 'scene', viewBox: '0 0 1600 920', preserveAspectRatio: 'xMidYMax meet', 'aria-label': empty ? '빈 정원' : `${name} 정원` });
  scene.innerHTML = drawn.svg;
  const tipName = el('b');
  const tipWhere = el('span');
  const tip = el('div', { class: 'tip', id: 'forest-tip', 'aria-hidden': 'true', hidden: '' }, tipName, tipWhere);
  const where = (t) => (t.origin ? `${t.zone}, “${t.origin}”에서 건너옴` : t.zone);

  // 고리는 맨 위 층에 그린다: 앞의 풀꽃·나무에 가리면 초점이 안 보인다
  const clearRing = () => scene.querySelector('.ring')?.remove();
  function ring(t, focused) {
    clearRing();
    const g = svgEl('g', { class: 'ring', transform: `translate(${t.x} ${t.y})`, 'aria-hidden': 'true' });
    const rx = t.ringR + 8;
    const ry = rx * 0.36;
    if (focused) g.append(svgEl('ellipse', { rx: rx + 3, ry: ry + 2, style: 'stroke:var(--ink);stroke-width:2px' }));
    g.append(svgEl('ellipse', { rx, ry, style: `stroke:#fff;stroke-width:${focused ? 3 : 2}px` }));
    scene.append(g);
  }
  function showTree(a, t) {
    ring(t, document.activeElement === a);
    const box = a.getBoundingClientRect();
    tipName.textContent = t.name;
    tipWhere.textContent = where(t);
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, box.left + box.width / 2))}px`;
    tip.style.top = `${Math.max(tip.offsetHeight + 56, box.top - 4) + scrollY}px`;
  }
  const hideTree = () => { clearRing(); tip.hidden = true; };
  for (const a of scene.querySelectorAll('a.tree')) {
    const t = drawn.trees.find((x) => x.index === Number(a.dataset.i));
    attr(a, { href: `#/sprout/${t.id}`, 'aria-label': `${t.name}, ${t.zone}` });
    a.onpointerenter = a.onfocus = () => showTree(a, t);
    a.onpointerleave = () => { if (document.activeElement !== a) hideTree(); };
    a.onblur = hideTree;
  }

  // 정원 바꾸기. 지금 정원이면 아무것도 하지 않는다.
  const go = (g, focus) => {
    focusNext = focus;
    location.hash = `#/garden/${g.id}`;
  };

  /* ───── 목차: 정원 → 구역 → 나무 → 가지 ───── */
  const toc = el('nav', { id: 'toc', 'aria-label': '목차', hidden: '' });
  function branchList(nodes, sproutId) {
    return el('ul', {}, ...nodes.map((n) => {
      const link = el('a', { href: `#/sprout/${sproutId}/${n.path.split('/').at(-1)}`, class: n.bent ? 'bent' : n.empty ? 'empty' : '' });
      if (n.bent) {
        const mark = svgEl('svg', { width: 12, height: 10, viewBox: '0 0 12 10', 'aria-hidden': 'true' });
        mark.append(svgEl('path', { d: 'M1 2L6 7L11 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }));
        link.append(mark, el('span', { class: 'sr' }, '어긋난 가지 '));
      }
      link.append(n.title);
      return el('li', {}, link, n.children.length ? branchList(n.children, sproutId) : null);
    }));
  }
  for (const g of gardens) {
    const here = g.id === garden.id;
    const button = el('button', { type: 'button', 'aria-current': String(here) }, g.name);
    const box = el('details', { class: 'g' }, el('summary', {}, button));
    box.open = here;
    button.onclick = (event) => {
      event.preventDefault();
      if (here) box.open = !box.open;
      else go(g, 'toc');
    };
    for (const z of sceneOf(state, g.name).zones.filter((x) => x.trees.length)) {
      const mark = svgEl('svg', { width: 10, height: 10, viewBox: '0 0 10 10', 'aria-hidden': 'true' });
      mark.append(svgEl('path', { d: 'M1 9C0 3 4 0 9 1C10 6 7 10 1 9Z', fill: SPECIES[z.species].mid }));
      const zone = el('details', { class: 'z' }, el('summary', {}, mark, z.name));
      zone.open = here;
      for (const t of z.trees) {
        const link = el('a', { href: `#/sprout/${t.id}` }, t.name);
        if (here) {
          link.onpointerenter = link.onfocus = () => ring(drawn.trees.find((x) => x.id === t.id), true);
          link.onpointerleave = link.onblur = clearRing;
        }
        zone.append(el('details', { class: 't' }, el('summary', {}, link), t.nodes.length ? branchList(t.nodes, t.id) : null));
      }
      box.append(zone);
    }
    toc.append(box);
  }

  const tocButton = el('button', { type: 'button', class: 'text-btn', id: 'toc-btn', 'aria-expanded': 'false', 'aria-controls': 'toc' }, '목차');
  const firstInToc = () => toc.querySelector('[aria-current=true]');
  function openToc() {
    // 머리줄이 두 줄로 접혀도 그 아래에서 연다.
    toc.style.top = `${document.querySelector('header').offsetHeight}px`;
    toc.hidden = false;
    tocButton.setAttribute('aria-expanded', 'true');
    firstInToc().focus();
  }
  tocButton.onclick = () => (toc.hidden ? openToc() : closeToc());
  // DOM에서 목차는 머리줄 뒤에 있다: 목차 버튼에서 Tab 하면 열린 패널로
  tocButton.onkeydown = (event) => {
    if (event.key !== 'Tab' || event.shiftKey || toc.hidden) return;
    event.preventDefault();
    firstInToc().focus();
  };

  /* ───── 머리줄과 씨앗 ───── */
  const choices = gardens.length ? el('div', { class: 'gardens', role: 'group', 'aria-label': '정원' }, ...gardens.map((g) => {
    const button = el('button', { type: 'button', 'aria-pressed': String(g.id === garden.id) }, g.name);
    button.onclick = () => { if (g.id !== garden.id) go(g, 'button'); };
    return button;
  })) : null;

  const words = el('input', { id: 'seed-in', type: 'text', required: '', maxlength: 200, placeholder: '궁금한 것을 심기…', autocomplete: 'off' });
  const send = el('button', { type: 'submit', class: 'btn primary' }, '심기');
  const note = el('p', { class: 'seed-note', role: 'status' });
  const form = el('form', { class: 'seed' }, el('label', { class: 'sr', for: 'seed-in' }, '씨앗'), words, send);
  form.onsubmit = (event) => {
    event.preventDefault();
    press(send, note, '심는 중…', async () => {
      const { sproutId } = await api('POST', '/api/sprouts', { words: words.value });
      location.hash = `#/sprout/${sproutId}`;
    });
  };

  if (empty) tocButton.hidden = true;
  const header = [
    tocButton,
    el('a', { class: 'brand', href: '#/' }, 'Silva'),
    el('nav', { class: 'views', 'aria-label': '화면' }, el('a', { href: '#/', 'aria-current': 'page' }, '숲'), el('a', { href: '#/roots' }, '뿌리')),
    choices,
    form,
    note,
  ].filter(Boolean);

  return {
    header,
    nodes: [toc, el('main', { id: 'main', tabindex: '-1' }, el('section', { class: 'garden' }, scene)), tip],
    mount() {
      const focus = focusNext;
      focusNext = null;
      if (empty) return;
      if (focus === 'toc') openToc();
      else if (focus === 'button') choices.querySelector('[aria-pressed=true]').focus();
    },
  };
}
