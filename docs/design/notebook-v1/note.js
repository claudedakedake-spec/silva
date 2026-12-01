// 버려도 되는 시안: 노트, 카드 판, 예시. 그리기 엔진은 tree.js. 설계: ../notebook-v1.md
// 사용자 글은 모두 textContent 로만 넣는다.

/* ───── 가지와 줄 ───── */
let seq = 0, branchSeq = 0, composing = false, holdSettle = false, boardSize = '';
const newLine = (text) => ({ id: ++seq, born: seq, text, rec: null, held: false, answered: false, checked: null, fix: null });
const lineKey = (s) => s.replace(/^\s*(↳ |- )?/, '').replace(/\s+/g, ' ').trim();
const newBranch = (title, parent, kind) => ({
  id: ++branchSeq, title, parent, kind, n: 0, lines: [newLine('')], gone: [], tags: [], pictures: [],
  ask: 0, open: null, openAt: 0, hint: false, answers: [], explained: false, explainNode: null, again: false, folded: false,
});
const here = () => state.branches.find((b) => b.id === state.here);
const byId = (id) => state.branches.find((b) => b.id === id);
const area = $('area');
const button = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });
// 지우기는 두 번 눌러야 한다.
function twice(text, run_, props) {
  let timer;
  const b = button(text, () => {
    clearTimeout(timer);
    if (b.dataset.armed) return run_();
    b.dataset.armed = '1';
    b.textContent = '한 번 더 누르면 지워져요';
    timer = setTimeout(() => { delete b.dataset.armed; b.textContent = text; }, 3000);
  }, props);
  return b;
}
const enterKey = (e) => e.key === 'Enter' && !e.isComposing && e.keyCode !== 229;

/* ───── 줄 추적: 기록 배열은 글칸의 줄과 1:1 ───── */
function sync(e) {
  const b = here();
  if (!b) return;
  const next = area.value.split('\n'), prev = b.lines.map((l) => l.text);
  if (next.join('\n') === prev.join('\n')) return;
  let a = 0;
  while (a < prev.length && a < next.length && prev[a] === next[a]) a++;
  let z = 0;
  while (z < prev.length - a && z < next.length - a && prev[prev.length - 1 - z] === next[next.length - 1 - z]) z++;
  const out = b.lines.slice(a, prev.length - z), added = next.slice(a, next.length - z);
  const kept = out.slice(0, added.length);
  kept.forEach((l, i) => {
    if (!l.rec && !l.held && !lineKey(l.text)) l.born = ++seq; // 비어 있던 줄에 처음 쓴다
    l.text = added[i];
  });
  out.slice(added.length).forEach((l) => bury(b, l));
  const fresh = added.slice(kept.length).map(newLine);
  b.lines.splice(a, out.length, ...kept, ...fresh);
  if (/^history(Undo|Redo)$/.test(e?.inputType || '')) revive(b, a, a + added.length);
  console.assert(b.lines.length === next.length, '줄 기록이 글과 어긋남');
}
const lineAt = (pos) => area.value.slice(0, pos).split('\n').length - 1;

// 내용 있는 줄에서 커서가 떠날 때 획 하나. 조합 중에는 아무것도 하지 않는다.
function settle(all = false) {
  const b = here();
  if (!b || composing || holdSettle) return;
  const caret = !all && document.activeElement === area ? lineAt(area.selectionStart) : -1;
  for (let i = 0; i < b.lines.length; i++) {
    if (i === caret) continue;
    const l = b.lines[i], key = lineKey(l.text);
    if (!l.rec && !l.held && key.length >= 2) commit(b, l);
    else if ((l.rec || l.held) && !key) { bury(b, l); b.lines[i] = newLine(l.text); }
    else if (l.rec && l.checked !== key) recheck(b, l);
  }
  paint();
}
function commit(b, l) {
  l.answered = Boolean(b.open) && l.born > b.openAt && !l.text.trim().endsWith('?') && lineKey(l.text).replace(/\s/g, '').length >= 4;
  if (l.answered) { l.asked = b.open; b.open = null; b.hint = false; }
  if (b.kind === 'stray') { l.held = true; l.checked = lineKey(l.text); }
  else {
    l.rec = strokeFor(b, l.answered);
    b.last = l.rec;
    strand(l.rec, true);
    recheck(b, l);
  }
  if (l.answered) answered(b, l);
}
function answered(b, l) {
  b.answers.push(l.text);
  const wasAgain = b.again;
  if (!wasAgain) b.ask++;
  b.again = false;
  if (wasAgain && b.explainNode) b.explainNode.open = false;
  const tell = !b.explained && b.answers.length >= topic(b.title).after;
  later(() => (tell ? explain(b) : question(b)), 900);
}
const erase = (record, on) => {
  if (!record || !state.drawn.includes(record)) return;
  record.erased = on;
  record.g.classList.toggle('erased', on);
};
function bury(b, l) {
  if (!l.rec && !l.held) return;
  erase(l.rec, true);
  erase(l.fix?.dashed, true);
  b.gone.push(l);
}
// 되돌리기로 돌아온 줄은 자기 획을 되찾는다(새 획 없음).
function revive(b, from, to) {
  for (let i = from; i < to; i++) {
    const now = b.lines[i], key = lineKey(now.text);
    if (now.rec || now.held || !key) continue;
    let j = b.gone.length - 1;
    while (j >= 0 && lineKey(b.gone[j].text) !== key) j--;
    if (j < 0) continue;
    const [old] = b.gone.splice(j, 1);
    old.text = now.text;
    erase(old.rec, false);
    erase(old.fix?.dashed, false);
    b.lines[i] = old;
  }
}

/* ───── 어긋난 것 ───── */
function recheck(b, l) {
  l.checked = lineKey(l.text);
  if (!l.rec) return;
  const fix = wrong(l.text);
  if (fix && !l.fix) {
    const shape_ = astray(l.rec.end);
    const wait = still ? 0 : Math.max(0, clock - performance.now()) + 600;
    const tag = { line: l, kind: 'fix', text: fix, open: true, chat: [] };
    l.fix = { shape: shape_, dashed: draw(shape_.dashes, 140, { delay: wait }), tag };
    b.tags.push(tag);
    $('arrivals').textContent = '미네르바가 한 줄에 쪽지를 달았어요';
  } else if (!fix && l.fix?.dashed) {
    solidify(l.fix, l.rec);
    Object.assign(l.fix.tag, { kind: 'fixed', node: null });
  }
}
function solidify(fix, rec) {
  const solid = draw(fix.shape.solid, 360, { end: rec.end, trail: rec.trail });
  const dashed = fix.dashed;
  fix.dashed = null;
  later(() => drop(dashed), 360);
  return solid;
}
// 내 말로 고쳐 쓴 글을 그 줄 아래에 넣고 점선을 실선으로.
function merge(b, l, text) {
  const i = b.lines.indexOf(l), lines = area.value.split('\n');
  const end = lines.slice(0, i + 1).join('\n').length;
  holdSettle = true;
  type(end, end, `\n  ↳ ${text}`);
  const added = b.lines[i + 1];
  added.rec = solidify(l.fix, l.rec);
  added.checked = lineKey(added.text);
  b.tags.splice(b.tags.indexOf(l.fix.tag), 1);
  holdSettle = false;
  paint();
}

/* ───── 질문과 설명 ───── */
function question(b) {
  if (b.again) b.open = topic(b.title).unknown ? AGAIN_UNKNOWN : AGAIN;
  else if (b.kind === 'seed' && fullSeed()) b.open = null;
  else b.open = topic(b.title).questions[b.ask] || null;
  b.openAt = seq;
  b.hint = false;
  if (b === here()) paintLadder();
}
function explain(b) {
  b.explained = true;
  b.again = true;
  const mine = el('p', {}, `지금까지 이렇게 적었어요. ${b.answers.map((a) => `“${cut(a.trim(), 40)}”`).join(' ')}`);
  b.explainNode = el('details', { className: 'explain', open: true, ontoggle: () => fit() }, el('summary', {}, '미네르바의 설명'), mine, ...topic(b.title).explain.map(rich));
  question(b);
  if (b !== here()) return;
  $('explain').replaceChildren(b.explainNode);
  if (!still) {
    const page = $('page');
    page.scrollTop += b.explainNode.getBoundingClientRect().top - page.getBoundingClientRect().top - 90;
  }
}
function paintLadder() {
  const b = here(), box = $('ladder');
  $('hint').replaceChildren();
  if (!b?.open) return box.replaceChildren();
  if (b.folded) return box.replaceChildren(button('미네르바의 질문 보기', () => { b.folded = false; paintLadder(); }));
  const answer = () => {
    area.focus();
    const end = area.value.length;
    area.setSelectionRange(end, end);
    if (area.value.split('\n').at(-1).trim()) type(end, end, '\n');
  };
  const other = () => { if (b.again) b.again = false; else b.ask++; question(b); };
  box.replaceChildren(
    el('p', {}, el('small', {}, '미네르바'), b.open),
    ...(b.hint ? [el('p', {}, '눈앞에서 해 볼 수 있는 장면 하나를 떠올려 보세요. 틀려도 괜찮아요.')] : []),
    el('div', {}, button('답 적기', answer), button('다른 질문', other), button('모르겠어요', () => { b.hint = true; paintLadder(); }), button('접어 두기', () => { b.folded = true; paintLadder(); })),
  );
  const next = !b.shared && b.kind !== 'stray' && nextItem(b);
  if (next) $('hint').append(sv('path', { d: leafD(next.budAt.p, next.budAt.a, 10, 4, () => 0.5), fill: 'none', stroke: 'var(--lead)', 'stroke-dasharray': '1.5 2', opacity: 0.35 }));
}

/* ───── 여백 쪽지 ───── */
const HOMUNCULUS = {
  '사과는 왜 떨어질까?': ['사과는 정말 뉴턴의 머리에 떨어졌을까요?', '뉴턴은 정원에서 떨어지는 사과를 보았다고 말했어요. 머리에 맞았다는 이야기는 나중에 붙었어요.'],
  '달은 왜 안 떨어질까?': ['달에서 사과를 놓으면 어떻게 떨어질까요?', '달의 중력은 지구의 약 6분의 1이에요.'],
  '깃털은 왜 천천히 떨어질까?': ['빗방울이 깃털처럼 떨어진다면 무엇이 달라질까요?', '작은 빗방울은 공기 저항 때문에 초속 몇 미터를 넘지 못해요.'],
};
const HELP = ['무게가 다르면 어떻게 될지 상상해 봐요.', '그 생각이 맞다면 어떤 장면에서 확인할 수 있을까요?', '방금 적은 말에서 가장 자신 없는 낱말은 무엇인가요?'];
const WHO = { fix: '미네르바', fixed: '미네르바', help: '미네르바', ask: '호문쿨루스' };
function say(b, tag, text) {
  tag.chat.push(`나: ${text}`);
  tag.node = null;
  later(() => {
    tag.chat.push(tag.kind === 'ask' ? '호문쿨루스: 왜 그렇게 생각했어요?' : `미네르바: ${HELP[(tag.chat.length >> 1) % 3]}`);
    tag.node = null;
    if (b === here()) paintTags();
  }, 600);
  if (b === here()) paintTags();
}
function tagNode(b, tag) {
  const title = tag.kind === 'fixed' ? '고쳐 썼어요' : tag.kind === 'help' ? (tag.chat[0]?.slice(3, 23) || '이 줄에서 막혔나요?') : tag.text;
  const summary = el('summary', {}, el('span', { className: 'who' }, WHO[tag.kind]), el('span', { className: 'line' }, title));
  const node = el('details', { className: `note-tag ${tag.kind}`, open: tag.open }, summary);
  const body = el('div', { className: 'body' });
  const remove = () => {
    if (tag.kind === 'fix' && tag.line.fix?.dashed) { drop(tag.line.fix.dashed); tag.line.fix = null; }
    b.tags.splice(b.tags.indexOf(tag), 1);
    paint();
    area.focus();
  };
  if (tag.kind === 'fix') {
    const words = el('p', {}, tag.text);
    const actions = el('div');
    const choose = () => actions.replaceChildren(twice('지우기', remove), button('내 말로 고쳐 쓰기', edit));
    function edit() {
      const input = el('input', { autocomplete: 'off', maxLength: 200, placeholder: '이해한 대로 다시 적기…', ariaLabel: '내 말로 고쳐 쓰기' });
      const submit = () => {
        const text = input.value.trim();
        if (!text) return;
        if (wrong(text)) { words.textContent = `아직 그대로예요. ${tag.text}`; return; }
        merge(b, tag.line, text);
        area.focus();
      };
      input.onkeydown = (e) => { if (enterKey(e)) { e.preventDefault(); submit(); } };
      actions.replaceChildren(input, button('합치기', submit));
      input.focus();
      fit();
    }
    choose();
    body.append(words, actions);
  } else if (tag.kind === 'fixed') {
    body.append(el('p', {}, '내 말로 고쳐 쓴 줄이 나무에 붙었어요.'));
  } else {
    const input = el('textarea', { rows: 1, placeholder: tag.kind === 'ask' ? '떠오른 대로 답하기…' : '어디서 막혔는지 적기…', ariaLabel: '답' });
    input.onkeydown = (e) => {
      if (!enterKey(e) || e.shiftKey) return;
      e.preventDefault();
      if (input.value.trim()) say(b, tag, input.value.trim());
    };
    if (tag.hook) body.append(el('p', {}, tag.hook));
    body.append(...tag.chat.map((c) => el('p', {}, c)), input);
    if (tag.kind === 'ask') body.append(button('가지로 키우기', () => openNote(push(tag.text, b).id)));
    body.append(twice('지우기', remove));
  }
  node.append(body);
  node.ontoggle = () => { tag.open = node.open; fit(); };
  node.onmouseenter = () => strand(tag.line.rec || b.last);
  node.onmouseleave = () => strand(b.last);
  summary.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); if (node.open) node.open = false; else toLine(tag.line); } };
  return node;
}
function paintTags() {
  const b = here(), box = $('tags');
  if (!b) return box.replaceChildren();
  const wanted = [];
  for (const l of b.lines) {
    if (l.answered && !b.tags.some((t) => t.line === l)) wanted.push((l.askedNode ||= el('p', { className: 'asked', title: l.asked }, l.asked)));
    for (const tag of b.tags.filter((t) => t.line === l)) wanted.push((tag.node ||= tagNode(b, tag)));
  }
  // 있던 쪽지는 다시 붙이지 않는다(입력 중인 초점이 빠지지 않게).
  for (const node of [...box.children]) if (!wanted.includes(node)) node.remove();
  wanted.forEach((node, i) => { if (box.children[i] !== node) box.insertBefore(node, box.children[i] || null); });
  fit();
}
function toLine(line) {
  const b = here(), i = b.lines.indexOf(line);
  const end = b.lines.slice(0, i + 1).map((l) => l.text).join('\n').length;
  area.focus();
  area.setSelectionRange(end, end);
}
// 글칸 높이를 내용만큼, 쪽지를 그 줄 옆에.
function fit() {
  const b = here();
  if (!b || $('note').hidden) return;
  const mirror = $('mirror'), box = $('tags');
  mirror.replaceChildren(...area.value.split('\n').map((t) => el('div', {}, t || '​')));
  mirror.style.top = `${area.offsetTop}px`;
  area.style.height = `${Math.max(mirror.offsetHeight, parseFloat(getComputedStyle(area).lineHeight) * 3)}px`;
  if (matchMedia('(max-width: 700px)').matches) return;
  let bottom = 0, i = 0;
  for (const node of box.children) {
    const line = node.classList.contains('asked') ? b.lines.find((l) => l.askedNode === node) : b.tags.find((t) => t.node === node)?.line;
    i = b.lines.indexOf(line);
    const top = Math.max(area.offsetTop + (mirror.children[i]?.offsetTop || 0), bottom);
    node.style.top = `${top}px`;
    bottom = top + node.offsetHeight;
  }
  box.style.minHeight = `${bottom}px`;
}
const fitSoon = () => requestAnimationFrame(fit);
// 커서 줄(비었으면 위의 줄)에 쪽지를 단다. 아직 안 센 줄이면 여기서 센다.
function lineForTag() {
  const b = here();
  let i = lineAt(area.selectionStart);
  while (i >= 0 && !lineKey(b.lines[i].text)) i--;
  if (i < 0) i = b.lines.findIndex((l) => lineKey(l.text));
  if (i < 0) { $('status').textContent = '먼저 한 줄 적어 주세요'; return null; }
  const l = b.lines[i];
  if (!l.rec && !l.held) commit(b, l);
  return l;
}
function call(kind, line = lineForTag(), first) {
  const b = here();
  if (!line) return;
  const [text, hook] = kind === 'ask' ? (HOMUNCULUS[b.title] || [`“${cut(line.text.trim(), 12)}”, 늘 그럴까요?`, '']) : ['', ''];
  const tag = { line, kind, text, hook, open: true, chat: [] };
  b.tags.push(tag);
  if (first) say(b, tag, first);
  paint();
  if (!still) tag.node?.querySelector('textarea')?.focus();
}

/* ───── 들여쓰기 (v7) ───── */
function indentLines(value, start, end, back) {
  const from = start ? value.lastIndexOf('\n', start - 1) + 1 : 0;
  const last = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const next = value.indexOf('\n', last);
  const to = next < 0 ? value.length : next;
  const text = value.slice(from, to).split('\n').map((line) => {
    if (back) return line.startsWith(' ') ? line.replace(/^ {1,2}/, '') : line.replace(/^↳ /, '');
    const [, space, rest] = line.match(/^( *)(.*)$/);
    return `  ${space}${/^(↳ |- )/.test(rest) ? '' : '↳ '}${rest}`;
  }).join('\n');
  return { from, to, text };
}
function carryIndent(line) {
  const [, space, mark = '', rest] = line.match(/^( *)(↳ )?(.*)$/);
  return mark && !rest.trim() ? '' : space + mark;
}
// execCommand 라야 Ctrl+Z 가 된다.
function type(from, to, text) {
  area.focus();
  area.setSelectionRange(from, to);
  if (!document.execCommand('insertText', false, text)) {
    area.setRangeText(text, from, to, 'end');
    sync({});
    settle();
  }
  fit();
}

/* ───── 사진과 그림 ───── */
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.max(1, Math.round(bitmap.width * k)), height: Math.max(1, Math.round(bitmap.height * k)) });
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}
function drawingPad() {
  const canvas = el('canvas', { width: 640, height: 384, role: 'img', ariaLabel: '그림판' });
  const pen = canvas.getContext('2d');
  let erasing = false, used = false;
  const at = (e) => [e.offsetX * canvas.width / canvas.clientWidth, e.offsetY * canvas.height / canvas.clientHeight];
  const line = (from, to) => {
    pen.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    Object.assign(pen, { lineWidth: erasing ? 16 : 2, lineCap: 'round', strokeStyle: '#3A3F45' });
    pen.beginPath();
    pen.moveTo(...from);
    pen.lineTo(...to);
    pen.stroke();
    used = true;
  };
  canvas.onpointerdown = (down) => {
    if (down.button) return;
    canvas.setPointerCapture(down.pointerId);
    let last = at(down);
    line(last, last);
    canvas.onpointermove = (move) => { const next = at(move); line(last, next); last = next; };
    canvas.onpointerup = canvas.onpointercancel = () => { canvas.onpointermove = null; };
  };
  const tools = [['펜', false], ['지우개', true]].map(([name, erase_]) => {
    const tool = button(name, () => { erasing = erase_; tools.forEach((other) => other.setAttribute('aria-pressed', other === tool)); });
    tool.setAttribute('aria-pressed', !erase_);
    return tool;
  });
  return { node: el('div', {}, el('div', {}, ...tools), canvas), data: () => (used ? canvas.toDataURL('image/png') : null) };
}
function openAttach(kind, view, data) {
  const b = here(), box = $('attach');
  const caption = el('input', { autocomplete: 'off', maxLength: 100, placeholder: '설명…', ariaLabel: '설명' });
  const close = () => { box.replaceChildren(); fit(); };
  const put = () => {
    const src = data();
    if (!src) { $('status').textContent = '아직 그린 것이 없어요'; return; }
    b.pictures.push({ src, kind, caption: caption.value.trim() });
    close();
    paintPictures();
  };
  caption.onkeydown = (e) => { if (enterKey(e)) { e.preventDefault(); put(); } };
  box.replaceChildren(view, caption, button('붙이기', put), button('그만두기', close));
  box.scrollIntoView({ block: 'nearest' });
}
async function addPhoto(file) {
  if (!file?.type.startsWith('image/') || !here()) return;
  try {
    const src = await shrink(file);
    openAttach('photo', el('img', { src, alt: '붙일 사진' }), () => src);
  } catch { $('status').textContent = '사진을 읽지 못했어요'; }
}
function paintPictures() {
  const b = here();
  $('sketches').replaceChildren(...(b?.pictures || []).map((p) => el('figure', {},
    el('img', { src: p.src, alt: p.caption || (p.kind === 'photo' ? '사진' : '그림') }),
    el('figcaption', {}, p.caption, ' ', twice('지우기', () => { b.pictures.splice(b.pictures.indexOf(p), 1); paintPictures(); })))));
}

/* ───── 심기와 뻗기 ───── */
function plant(title) {
  state.title = title;
  geo = shape(pickSeed());
  lastHabit = geo.habit;
  const b = newBranch(title, null, 'seed');
  state.branches.push(b);
  state.here = b.id;
  sprout();
  label(cut(title, 15), 362, 530, 'end', 'seed');
  later(() => question(b), 700);
  return b;
}
// 나무에 큰 가지 하나. 자리가 다 차면 부모 가지에 빗금만 더한다.
function growLimb(b) {
  const parent = byId(b.parent);
  if (state.boughs >= geo.slots.length) {
    b.shared = true;
    const slot_ = parent.kind !== 'seed' && !parent.shared ? geo.slots[parent.q] : null;
    b.limbs = slot_ ? [slot_.main, slot_.arm] : geo.roots;
    return;
  }
  b.q = state.boughs++;
  const limb = geo.slots[b.q];
  seedTo(limb.axis, Math.ceil(limb.u * (limb.axis.P.length - 1)));
  b.last = drawItem(limb.first, false);
  const a = limb.A[3] * deg, up = 5 + limb.hw(2), turn = clamp(limb.A[3] - 90 * limb.s, -65, 65);
  b.name = label(cut(b.title, 11), limb.P[1].x - Math.cos(a) * limb.s * up, limb.P[1].y - Math.sin(a) * limb.s * up, limb.s < 0 ? 'end' : 'start', 'name', turn, 'names');
}
function push(title, parent, kind = 'bough') {
  const b = newBranch(title, parent.id, kind);
  state.branches.push(b);
  if (kind === 'stray') b.dash = draw(astray(parent.last?.end || { x: 400, y: 522, a: 0 }).dashes, 140);
  else growLimb(b);
  question(b);
  return b;
}
function mergeBranch() {
  const b = here();
  if (b?.kind !== 'stray') return;
  settle(true);
  drop(b.dash);
  b.kind = 'bough';
  growLimb(b);
  for (const l of b.lines.filter((x) => x.held)) {
    l.held = false;
    l.rec = strokeFor(b, l.answered);
    b.last = l.rec;
    recheck(b, l);
  }
  paint();
  strand(b.last, true);
}

/* ───── 화면 ───── */
const TIMELINE = [
  ['기원전 350년경', '아리스토텔레스, 무거운 것이 더 빨리 떨어진다고 봄', ['사과는 왜 떨어질까?']],
  ['1589년경', '갈릴레이, 피사의 탑 실험(제자의 전기에 전함)', ['사과는 왜 떨어질까?', '누가 처음 말했나']],
  ['1638년', '갈릴레이 『새로운 두 과학』, 낙하의 보편성', ['깃털은 왜 천천히 떨어질까?', '누가 처음 말했나']],
  ['1687년', '뉴턴 『프린키피아』, 만유인력', ['사과는 왜 떨어질까?', '달은 왜 안 떨어질까?', '질량과 무게']],
  ['1915년', '아인슈타인, 일반 상대성 이론', ['사과는 왜 떨어질까?']],
  ['1971년', '아폴로 15호, 달에서 망치와 깃털', ['깃털은 왜 천천히 떨어질까?', '우주정거장에서는 왜 뜰까?']],
];
function paint() {
  const b = here();
  $('plantForm').hidden = Boolean(b);
  $('body').hidden = !b;
  $('title').textContent = b ? b.title : '심을 궁금증';
  $('empty').style.display = b ? 'none' : '';
  const path_ = [];
  for (let x = b; x; x = byId(x.parent)) path_.unshift(x);
  $('crumbs').replaceChildren(...(b ? [el('li', {}, el('a', { href: '#/board', id: 'toBoard' }, '카드 판')),
    ...path_.map((x) => el('li', {}, x === b ? el('span', { ariaCurrent: 'page' }, x.title) : el('a', { href: `#/note/${x.id}` }, x.title)))] : []));
  for (const id of ['toTags', 'toAsk', 'grow', 'foot']) $(id).hidden = !b;
  $('merge').hidden = b?.kind !== 'stray';
  state.branches.forEach((x) => { if (x.name) x.name.g.style.display = x === b ? '' : 'none'; });
  $('timeline').replaceChildren(...(b && state.branches[0].title === '사과는 왜 떨어질까?' ? TIMELINE : []).map(([year, text, at]) =>
    el('li', { className: at.includes(b.title) ? 'now' : '' }, el('b', {}, year), el('span', { title: text }, text))));
  paintLadder();
  paintTags();
}
let tabOut = false;
function keys() {
  $('keys').replaceChildren(el('kbd', {}, 'Tab'), tabOut ? ' 다음 칸으로 · ' : ' 들여쓰기 · ', el('kbd', {}, 'Alt+↓'), ' 이 줄의 쪽지 · ', el('kbd', {}, 'Esc'), ' 나가기');
}
function load() {
  const b = here();
  area.value = b ? b.lines.map((l) => l.text).join('\n') : '';
  area.setAttribute('aria-label', b ? `“${b.title}” 노트` : '노트');
  $('explain').replaceChildren(...(b?.explainNode ? [b.explainNode] : []));
  $('attach').replaceChildren();
  $('tags').replaceChildren();
  $('status').textContent = '';
  paintPictures();
  paint();
  strand(b?.last);
}
// 다른 노트로 가기 전에 커서 줄까지 센다.
function leave() {
  if (document.activeElement === area) area.blur();
  settle(true);
}
function openNote(id) {
  leave();
  state.here = id;
  if (location.hash !== `#/note/${id}`) history.replaceState(null, '', `#/note/${id}`);
  $('note').hidden = false;
  $('board').hidden = true;
  load();
}
function route() {
  if (location.hash === '#/board') {
    leave();
    $('note').hidden = true;
    $('board').hidden = false;
    boardSize = '';
    paintBoard();
    return;
  }
  const wanted = Number(location.hash.match(/^#\/note\/(\d+)/)?.[1]);
  const id = byId(wanted)?.id ?? state.branches[0]?.id ?? null;
  const wasBoard = $('note').hidden;
  if (id !== state.here || wasBoard) {
    leave();
    state.here = id;
    $('note').hidden = false;
    $('board').hidden = true;
    load();
  }
}

/* ───── 카드 판: 연필 마인드맵 ───── */
function place() {
  const children = (b) => state.branches.filter((c) => c.parent === b.id);
  const spot = new Map();
  let leaf = 0, deepest = 0;
  const lay = (b, depth) => {
    deepest = Math.max(deepest, depth);
    const ys = children(b).map((c) => lay(c, depth + 1));
    const y = ys.length ? (ys[0] + ys.at(-1)) / 2 : leaf++;
    spot.set(b.id, { depth, y });
    return y;
  };
  lay(state.branches[0], 0);
  const paper = $('paper');
  const col = clamp((paper.clientWidth - 96 - 280) / Math.max(1, deepest), 300, 640);
  const row = clamp((paper.clientHeight - 80) / Math.max(1, leaf), 150, 260);
  const top = Math.max(40, (paper.clientHeight - (leaf - 1) * row - 120) / 2), side = Math.max(48, (paper.clientWidth - deepest * col - 280) / 2);
  return new Map([...spot].map(([id, s]) => [id, { x: side + s.depth * col, y: top + s.y * row }]));
}
function paintBoard() {
  const paper = $('paper');
  boardSize = `${paper.clientWidth}x${paper.clientHeight}`;
  const seed = state.branches[0];
  $('boardTitle').textContent = seed ? `${seed.title} 카드 판` : '카드 판';
  $('back').href = `#/note/${state.here ?? 0}`;
  paper.querySelector('.nothing')?.remove();
  $('cards').replaceChildren();
  $('pencil').replaceChildren();
  if (!seed) {
    paper.append(el('p', { className: 'nothing' }, '아직 심은 궁금증이 없어요. ', el('a', { href: '#/note/0' }, '노트에서 하나 심기')));
    return;
  }
  const spots = place(), nodes = new Map();
  for (const b of state.branches) {
    const preview = b.lines.map((l) => l.text.trim()).filter(Boolean).slice(0, 2).join('\n');
    const add = button('+ 가지', () => {
      if (card.querySelector('form')) return;
      const input = el('input', { autocomplete: 'off', maxLength: 200, placeholder: '더 알고 싶은 것…', ariaLabel: '새 가지' });
      const form = el('form', { onsubmit: (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) return form.remove();
        const made = push(name, b);
        paintBoard();
        $('cards').querySelector(`[data-id="${made.id}"] a`).focus();
      } }, input);
      input.onkeydown = (e) => { if (e.key === 'Escape') { form.remove(); add.focus(); } };
      card.append(form);
      input.focus();
    }, { className: 'add', ariaLabel: `“${b.title}”에서 새 가지` });
    const card = el('li', { className: `card ${b.kind}` },
      ...(b.kind === 'stray' ? [el('span', { className: 'label' }, '어긋난 가지')] : []),
      el('h2', {}, el('a', { href: `#/note/${b.id}` }, b.title)),
      el('p', {}, preview || '아직 적지 않았어요'), add);
    card.dataset.id = b.id;
    const at = spots.get(b.id);
    card.style.left = `${at.x}px`;
    card.style.top = `${at.y}px`;
    $('cards').append(card);
    nodes.set(b.id, { card, at, empty: !preview });
  }
  let svg = '', width = 0, height = 0;
  const box = (id) => { const n = nodes.get(id); return { x: n.at.x, y: n.at.y, w: n.card.offsetWidth, h: n.card.offsetHeight }; };
  for (const b of state.branches) {
    const r = rng(hash(`card${b.id}`)), c = box(b.id), cls = b.kind === 'stray' ? 'stray' : nodes.get(b.id).empty ? 'faint' : '';
    const j = () => (r() - 0.5) * 3, over = () => 1 + r() * 2;
    width = Math.max(width, c.x + c.w + 48);
    height = Math.max(height, c.y + c.h + 70);
    let mine = '';
    if (b.kind === 'seed') {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      mine = hand(Array.from({ length: 25 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2, k = 0.97 + r() * 0.06;
        return pt(cx + Math.cos(a) * (c.w / 2 + 14) * k, cy + Math.sin(a) * (c.h / 2 + 12) * k);
      }), r, 1.2);
    } else {
      const [x0, y0, x1, y1] = [c.x, c.y, c.x + c.w, c.y + c.h];
      mine = hand([pt(x0 - over(), y0 + j()), pt(x1 + over(), y0 + j())], r) + hand([pt(x1 + j(), y0 - over()), pt(x1 + j(), y1 + over())], r)
        + hand([pt(x1 + over(), y1 + j()), pt(x0 - over(), y1 + j())], r) + hand([pt(x0 + j(), y1 + over()), pt(x0 + j(), y0 - over())], r);
    }
    if (b.parent) {
      const p = box(b.parent), from = pt(p.x + p.w + (byId(b.parent).kind === 'seed' ? 14 : 0), p.y + p.h / 2), to = pt(c.x, c.y + c.h / 2);
      const pull = Math.max(40, (to.x - from.x) / 2);
      mine += hand(Array.from({ length: 13 }, (_, i) => {
        const t = i / 12, s = 1 - t;
        return pt(s ** 3 * from.x + 3 * s * s * t * (from.x + pull) + 3 * s * t * t * (to.x - pull) + t ** 3 * to.x,
          s ** 3 * from.y + 3 * s * s * t * from.y + 3 * s * t * t * to.y + t ** 3 * to.y);
      }), r);
    }
    if (cls) mine = mine.replace(/<path( class="ghost")?/g, `<path class="${cls}"`);
    svg += mine;
  }
  $('pencil').setAttribute('width', width);
  $('pencil').setAttribute('height', height);
  $('pencil').innerHTML = svg.replaceAll(' pathLength="1"', ''); // 숫자와 고정 속성만 든 문자열
}

/* ───── 처음부터, 다시 그리기 ───── */
function reset() {
  run++;
  clock = 0;
  state = blank();
  geo = null;
  seq = branchSeq = 0;
  composing = holdSettle = tabOut = false;
  for (const id of ['strokes', 'names', 'hint', 'strand']) $(id).replaceChildren();
  history.replaceState(null, '', '#/note/0');
  $('note').hidden = false;
  $('board').hidden = true;
  load();
}
function replay() {
  clock = 0;
  for (const id of ['strokes', 'names', 'strand']) $(id).replaceChildren();
  const each = Math.min(120, 8000 / Math.max(1, state.drawn.length));
  for (const record of state.drawn) attach(record, each);
  paint();
}

/* ───── 예시 ───── */
const PRELOAD = [
  ['plant', '사과는 왜 떨어질까?'],
  ['line', '나무에서 사과가 떨어지는 걸 봤다.'],
  ['line', '사과는 뉴턴 머리에 떨어졌다.'], ['erase', '사과는 뉴턴 머리에 떨어졌다.'],
  ['line', '손을 놓으면 연필도 바닥으로 간다?'],
  ['line', '곧장 아래로, 무거운 물체가 먼저 떨어진다.'],
  ['rewrite', '공기만 없으면 무거운 것도 가벼운 것도 같이 떨어진다.'],
  ['line', '지구가 무언가를 끌어당기는 것 같다.'],
  ['line', '지구가 질량 있는 것을 당기는데, 무거우면 그만큼 움직이기도 어려워서 결국 다 같이 떨어진다.'],
  ['line', '  ↳ 빗방울도 돌멩이도 다 아래로 간다?'],
  ['line', '공기가 없으면 깃털과 쇠공이 같이 떨어질 것 같다. 달에서 해 본 실험이 있다.'],
  ['tag', 'ask', '나무에서 사과가 떨어지는 걸 봤다.'],
  ['sketch'],
  ['push', '달은 왜 안 떨어질까?', 0],
  ['line', '지구가 달도 끌어당기긴 할 것 같다.'],
  ['line', '옆으로 아주 빨리 움직여서 떨어지는 만큼 비껴 간다.'],
  ['line', '아주 세게 던진 공은 땅이 둥글어서 계속 빗나갈 것 같다.'],
  ['line', '  ↳ 달은 계속 떨어지는 중인데 옆으로 가는 속도 때문에 지구를 돈다.'],
  ['push', '우주정거장에서는 왜 뜰까?', '달은 왜 안 떨어질까?'],
  ['push', '깃털은 왜 천천히 떨어질까?', 0],
  ['line', '공기가 깃털을 받쳐 준다.'],
  ['line', '뭉치면 공기를 덜 받아서 빨리 떨어질 것 같다.'],
  ['line', '빨라질수록 공기 저항이 커져서 무게와 같아지면 더는 안 빨라진다.'],
  ['tag', 'help', '뭉치면 공기를 덜 받아서 빨리 떨어질 것 같다.', '종단 속도가 뭔지 아직 헷갈려'],
  ['push', '질량과 무게', '깃털은 왜 천천히 떨어질까?'],
  ['stray', '누가 처음 말했나', 0],
  ['line', '피사의 탑 이야기는 제자가 쓴 전기에만 나온다.'],
  ['select', 0],
];
function sketch() {
  const canvas = el('canvas', { width: 320, height: 200 }), pen = canvas.getContext('2d');
  Object.assign(pen, { strokeStyle: '#3A3F45', lineWidth: 2, lineCap: 'round' });
  pen.beginPath(); pen.arc(90, 60, 30, 0, Math.PI * 2); pen.stroke();
  pen.beginPath(); pen.moveTo(90, 30); pen.quadraticCurveTo(92, 16, 102, 10); pen.quadraticCurveTo(120, 8, 124, 20); pen.quadraticCurveTo(106, 28, 92, 18); pen.stroke();
  pen.setLineDash([6, 8]);
  for (const x of [66, 90, 114]) { pen.beginPath(); pen.moveTo(x, 100); pen.lineTo(x, 165); pen.stroke(); }
  pen.setLineDash([]);
  pen.beginPath(); pen.moveTo(30, 180); pen.quadraticCurveTo(160, 170, 290, 182); pen.stroke();
  return canvas.toDataURL('image/png');
}
// 글을 바꾸고 커서 없이 맞춘다(예시와 시험용). 사용자가 쓰는 것과 같은 길을 탄다.
function setText(value, inputType) {
  area.value = value;
  sync({ inputType });
  settle(true);
}
const addLine = (text) => setText(area.value ? `${area.value}\n${text}` : text);
const find = (text) => here().lines.find((l) => l.text === text);
function act([kind, a, c, d]) {
  const named = (x) => (x === 0 ? state.branches[0] : state.branches.find((b) => b.title === x));
  if (kind === 'plant') openNote(plant(a).id);
  else if (kind === 'push') openNote(push(a, named(c)).id);
  else if (kind === 'stray') openNote(push(a, named(c), 'stray').id);
  else if (kind === 'select') openNote(named(a).id);
  else if (kind === 'line') addLine(a);
  else if (kind === 'erase') setText(area.value.split('\n').filter((t) => t !== a).join('\n'));
  else if (kind === 'rewrite') {
    const line = here().lines.find((l) => l.fix?.dashed);
    if (line) { merge(here(), line, a); area.blur(); settle(true); }
  } else if (kind === 'tag') call(a, find(c), d);
  else if (kind === 'sketch') { here().pictures.push({ src: sketch(), kind: 'drawing', caption: '사과가 떨어지는 길' }); paintPictures(); }
}
function preload() {
  const was = still;
  still = true;
  reset();
  PRELOAD.forEach(act);
  // 처음 화면에서는 쪽지를 접어 둔다(질문 글이 제 줄 옆에 남게).
  state.branches.forEach((b) => b.tags.forEach((t) => { t.open = false; t.node = null; }));
  load();
  still = was;
  area.blur();
  $('page').scrollTop = 0;
}

/* ───── 시험 ───── */
function check() {
  const was = still;
  still = true;
  fixed = 7;
  let ok = true;
  const expect = (good, message) => { if (!good) { ok = false; console.assert(false, message); } };
  const ids = () => here().lines.map((l) => l.id).join();
  const strokes = () => $('strokes').children.length;
  reset(); openNote(plant('시험 궁금증').id);
  setText('첫째 줄\n둘째 줄\n셋째 줄');
  const [before, count] = [ids(), strokes()];
  setText('첫째 줄\n둘째 줄을 고침\n셋째 줄');
  expect(ids() === before && strokes() === count, '고친 줄에 새 획');
  const middle = here().lines[1];
  setText('첫째 줄\n셋째 줄');
  expect(middle.rec.erased && strokes() === count, '지운 줄이 자국이 아님');
  setText('첫째 줄\n둘째 줄을 고침\n셋째 줄', 'historyUndo');
  expect(here().lines[1] === middle && !middle.rec.erased && strokes() === count, '되돌리기가 같은 획을 못 살림');
  setText('첫째 줄\n끼운 줄\n둘째 줄을 고침\n셋째 줄');
  expect(here().lines[2] === middle && strokes() === count + 1, '끼워 넣기');
  const drawn = state.drawn.length;
  composing = true;
  setText(`${area.value}\n조합 중`);
  expect(state.drawn.length === drawn, '조합 중에 획');
  composing = false;
  settle(true);
  fixed = null;
  preload(); still = true;
  const snap = [...$('strokes').children].map((g) => [g, g.innerHTML]);
  addLine('맨 끝에 더한 줄'); setText(`맨 앞에 더한 줄\n${area.value}`); setText(area.value.split('\n').slice(2).join('\n'));
  act(['push', '또 다른 궁금증', 0]); addLine('새 가지의 줄');
  expect(snap.every(([g, html]) => g.isConnected && g.innerHTML === html), '이미 그린 획이 바뀜');
  fixed = 7; preload(); still = true;
  const one = $('strokes').innerHTML.replace(/ style="[^"]*"/g, '');
  preload(); still = true;
  expect(one === $('strokes').innerHTML.replace(/ style="[^"]*"/g, ''), '같은 씨앗인데 다른 그림');
  fixed = null;
  still = was;
  console.log(ok ? 'check ok' : 'check failed');
}

/* ───── 연결 ───── */
area.addEventListener('compositionstart', () => { composing = true; });
area.addEventListener('compositionend', (e) => { composing = false; sync(e); settle(); });
area.addEventListener('input', (e) => { if (!composing && !e.isComposing) { sync(e); settle(); } fitSoon(); });
area.addEventListener('blur', () => settle());
document.addEventListener('selectionchange', () => {
  if (document.activeElement !== area || composing) return;
  settle();
  const l = here()?.lines[lineAt(area.selectionStart)];
  strand(l?.rec && !l.rec.erased ? l.rec : here()?.last);
});
area.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (tabOut) $('toBoard')?.focus();
    tabOut = !tabOut;
    return keys();
  }
  if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) {
    if (tabOut) { tabOut = false; return keys(); }
    e.preventDefault();
    const { from, to, text } = indentLines(area.value, area.selectionStart, area.selectionEnd, e.shiftKey);
    if (text !== area.value.slice(from, to)) type(from, to, text);
    return;
  }
  if (tabOut) { tabOut = false; keys(); }
  if (e.altKey && e.key === 'ArrowDown') {
    e.preventDefault();
    const b = here(), at = lineAt(area.selectionStart);
    const tag = [...b.tags].reverse().find((t) => b.lines.indexOf(t.line) >= 0 && b.lines.indexOf(t.line) <= at);
    tag?.node.querySelector('summary').focus();
  } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && area.selectionStart === area.selectionEnd) {
    const start = area.value.lastIndexOf('\n', area.selectionStart - 1) + 1;
    const line = area.value.slice(area.selectionStart ? start : 0, area.selectionStart);
    const carry = carryIndent(line);
    if (/^ *↳ /.test(line)) {
      e.preventDefault();
      if (carry) type(area.selectionStart, area.selectionStart, `\n${carry}`);
      else type(start, area.selectionStart, '');
    }
  }
});
area.onpaste = (e) => { const file = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')); if (file) { e.preventDefault(); addPhoto(file); } };
$('page').ondragover = (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); };
$('page').ondrop = (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addPhoto(e.dataTransfer.files[0]); } };
$('photo').onclick = () => $('picker').click();
$('picker').onchange = () => { addPhoto($('picker').files[0]); $('picker').value = ''; };
$('draw').onclick = () => { const pad = drawingPad(); openAttach('drawing', pad.node, pad.data); };
$('homunculus').onclick = () => call('ask');
$('minerva').onclick = () => call('help');
$('merge').onclick = mergeBranch;
$('toTags').onclick = () => ($('tags').querySelector('summary') || area).focus();
$('toAsk').onclick = () => ($('ladder').querySelector('button') || area).focus();
$('grow').onsubmit = (e) => {
  e.preventDefault();
  const name = $('growName').value.trim();
  if (!name) return;
  $('growName').value = '';
  leave();
  openNote(push(name, here()).id);
};
$('plantForm').onsubmit = (e) => {
  e.preventDefault();
  const name = $('seedName').value.trim();
  if (!name) return;
  $('seedName').value = '';
  openNote(plant(name).id);
};
$('replay').onclick = () => state.drawn.length && replay();
const armed = (id, run_) => {
  const old = $(id);
  const next = twice(old.textContent, () => { run_(); delete next.dataset.armed; next.textContent = old.textContent; }, { id });
  old.replaceWith(next);
};
armed('reset', reset);
armed('example', preload);
addEventListener('hashchange', route);
addEventListener('resize', fitSoon);
document.fonts.ready.then(fit);
new ResizeObserver(() => {
  const paper = $('paper');
  if (!$('board').hidden && boardSize !== `${paper.clientWidth}x${paper.clientHeight}` && !paper.querySelector('form')) paintBoard();
}).observe($('paper'));

keys();
const startHash = location.hash;
state = blank();
if (location.search.includes('check')) check();
else if (location.search.includes('empty')) reset();
else {
  preload();
  if (startHash === '#/board') { location.hash = '#/board'; route(); }
}
