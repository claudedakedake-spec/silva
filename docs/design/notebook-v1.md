# Silva notebook-v1: 연필 나무 공책과 종이 마인드맵 (디자인 틀)

> **구현하며 바꾼 것 (2026-11-30, `notebook-v1/`이 기준):** 사다리에 `모르겠어요`(고정 힌트) 추가. 예시의 쪽지는 접어 둔다. 쪽지가 있는 줄은 질문 글을 숨긴다. 1000px 이하에서는 노트가 나무보다 위. 카드 판은 간격 상한 640×260, 가운데 정렬. ?check는 씨앗 505개 검사를 빼고 줄 추적·획 불변·같은 씨앗만 본다.

기준: `docs/intent/notebook-note-and-board.md`(확정, 이 문서보다 우선), `docs/intent/hand-drawn-tree-and-minerva.md`, `CLAUDE.md`. 버려도 되는 시안이다. 구현은 Sonnet이 한다.

**하지 말 것:** `app/`, `app/data/`는 열지도 고치지도 않는다(다른 세션이 작업 중). 미네르바 긴 글의 읽기 모양(글꼴, 줄 길이, 문단 나눔)은 새로 디자인하지 않는다. tree-v2의 마크업과 CSS를 그대로 옮긴다. 점수, 개수, 진행 표시, 알림, 팝업(`alert`, `confirm`, 모달)은 없다. AI가 내 글을 고쳐 쓰지 않는다.

**만드는 것:** `docs/design/notebook-v1/` 정적 시안. 더블클릭(file://)으로 열린다. `defer` 일반 스크립트만 쓰고(ES 모듈, `fetch`, 의존성 없음), 상태는 메모리에만 두고, AI는 가짜다.

```text
notebook-v1/
  index.html   화면 뼈대 두 개(노트, 카드 판), SVG 필터 #rub
  tree.js      tree-v2/tree.js 사본 + 작은 수정(3절)
  note.js      새 파일: 줄 추적, 노트 화면, 꼬리표, 사다리, 사진·그림, 카드 판, 길 찾기, 예시, ?check
  tree.css     tree-v2/tree.css 사본 + 수정(5절)
  fonts/       tree-v2/fonts 그대로 복사
```

`index.html`: `<script src="tree.js" defer></script><script src="note.js" defer></script>`(이 순서). 두 파일은 최상위 `const`/`let`을 서로 그대로 쓴다.

## 1. 방향

- **한 문장:** 펼친 공책 한 권. 왼쪽 쪽에는 내가 쓴 줄만큼 자라는 연필 나무와 그 아래 짧은 연표가 있고, 오른쪽 쪽은 줄 친 넓은 종이라서 아무 줄이나 쓰고 고치고 지운다. 미네르바와 호문쿨루스는 그 줄 옆 여백에 연필로 적은 작은 쪽지로 끼어든다. 카드 판은 같은 종이 위에 연필로 그린 마인드맵이다.
- **대담함은 한 곳:** tree-v2의 획이 그어지는 나무. 새로 생기는 볼거리는 지우개 자국(지운 줄의 획)과 연필 마인드맵 두 가지뿐이고, 둘 다 나무와 같은 `hand()` 선으로 그린다. 단추, 글, 테두리는 tree-v2처럼 조용히 둔다.
- **토큰과 글꼴:** tree-v2 `:root` 그대로(`--desk #B9BEB5`, `--paper #F2F3EE`, `--rule`, `--lead #3A3F45`, `--lead-soft #686D73`, `--ink #2A5785`(파란 줄기 전용), `--sepia #7A5E45`(미네르바), `--hand` 고운바탕(내 글), `--voice` 고운돋움(AI와 단추)). 새 색은 없다. 호문쿨루스는 `--lead-soft`.
- **피드백 반영:** 나무만 있던 시안은 비어 보였다. 그래서 (1) 오른쪽 종이가 화면 끝까지 줄을 치고, (2) 여백 칸에 쪽지와 질문이 줄마다 붙고, (3) 처음 열 때 예시 나무(9절)가 이미 자라 있다.

## 2. 화면과 크기

길은 주소의 해시 두 가지: `#/note/<id>`(기본, 없으면 줄기 노트) / `#/board`. `hashchange` 하나로 바꾼다. 두 화면은 `index.html` 안의 `<main id="note">`, `<main id="board">`이고 하나만 보인다(`hidden`).

### 2.1 노트 화면

```text
1366×768 (.desk 안쪽 여백 12 → .book 1342×744)
┌ .left 423 (clamp(360px, 31vw, 600px)) ┬ .right 919 ─────────────────────────────────────────────┐
│ .tools(오른쪽 정렬, 32): 다시 그려 보기 │ .crumbs 48: 카드 판 › 사과는 왜… › 달은…  꼬리표로 가기  │
│         처음부터  예시로 되돌리기        │             질문으로 가기     [새 가지: 더 알고 싶은 것…][뻗기] │
│ ┌ svg#tree viewBox 120 30 560 720 ┐    │ .page (세로 스크롤, 줄 친 종이가 끝까지) ────────────────┤
│ │  연필 나무 (meet, 약 400×515)     │    │48│ h1 가지 이름                     │24│ 여백 칸 240        │
│ │                                  │    │  │ textarea (내 줄들, 내용만큼 자람)    ┄┄ 쪽지 / 물은 질문  │
│ │                                  │    │  │ .ladder  미네르바  질문 …          │  │                    │
│ └──────────────────────────────────┘    │  │          답 적기 · 다른 질문 · 접어 두기                  │
│ .timeline (나머지 높이, 넘치면 스크롤)   │  │ details.explain (미네르바의 설명)  │  │                    │
│  ─┬ 기원전 350년경 아리스토텔레스 …     │  │ .sketches (사진·그림) / .attach     │  │                    │
│   ┼ 1589년경 갈릴레이 …                 │ .foot 44: 사진 붙이기 그리기 호문쿨루스 부르기 미네르바에게 묻기 │
│   ┼ 1687년 뉴턴 …                       │           (오른쪽) Tab 들여쓰기 · Alt+↓ 이 줄의 쪽지 · Esc   │
└────────────────────────────────────────┴───────────────────────────────────────────────────────┘
```

- `.desk { height: 100dvh; min-height: 600px; padding: 12px; overflow: hidden }`(tree-v2). `.book { display: grid; grid-template-columns: clamp(360px, 31vw, 600px) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) }`.
- `.left { display: grid; grid-template-rows: 32px minmax(0, 1fr) auto; padding: 12px 12px 16px }`. `#tree`는 가운데 행을 채운다(`width: 100%; height: 100%`, `meet`). `.timeline { max-height: 30%; overflow-y: auto }`.
- `.right { display: grid; grid-template-rows: 48px minmax(0, 1fr) 44px; min-width: 0 }`. `.page { overflow-y: auto; overscroll-behavior: contain; padding: 8px 24px 32px 48px; background: repeating-linear-gradient(transparent 0 calc(var(--lh) - 1px), var(--rule) calc(var(--lh) - 1px) var(--lh)); background-attachment: local }`. 왼쪽 여백선: `.page::before`처럼 `left: 32px`의 세로 1px `rgb(122 94 69 / .25)`(공책의 붉은 여백선 대신 옅은 갈색).
- `.sheet { position: relative; display: grid; grid-template-columns: minmax(0, 40em) minmax(240px, 1fr); column-gap: 24px }`. 1열에 `h1`, `textarea`, `.ladder`, `.explain`, `.sketches`, `.attach`. 2열은 비워 두고 `.tags { position: absolute; top: 0; right: 0; width: calc(100% - 40em - 24px); max-width: 420px }`(실제 값은 2열 시작 x를 `fit()`에서 재서 `left`로 준다. 아래 6절).
- **글 크기:** `--fs: 16px; --lh: 30px`. `@media (min-width: 1700px) { :root { --fs: 18px; --lh: 32px } }`. textarea와 거울, `.ladder`, 꼬리표 접힌 줄 높이는 모두 `--lh` 격자.
- **계산한 값:** 1366×768: 왼쪽 423(나무 약 400×515, 연표 약 190 = 6줄), 글칸 583px(16px 한글 약 36자), 여백 칸 240, 종이에 줄 약 20줄. 1920×990: `.book` 1896×966, 왼쪽 595(나무 약 571×735, 연표 약 190), 글칸 720px(18px, 약 40자), 여백 칸 약 485(쪽지는 `max-width: 420px`).
- **1000px 이하(900 포함):** `.desk { height: auto; overflow: visible }`, `.book { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto }`, `.left { height: auto }`, `#tree { height: min(80vw, 560px) }`, `.timeline { max-height: none }`, `.page { overflow: visible }`. 900에서 글칸 = 876 − 72 − 24 − 240 = 540px.
- **700px 이하:** `.sheet { grid-template-columns: minmax(0, 1fr) }`, `.tags { position: static; width: auto; margin-top: 16px }`, 쪽지 `position: static`, `.tag .at { display: inline }`(그 줄 앞 16자 인용). 그 아래 폭은 이번에 확인하지 않는다.
- 모든 그리드·플렉스 자식 `min-width: 0`. `* { overflow-wrap: anywhere; word-break: keep-all }`(tree-v2).

### 2.2 카드 판

```text
┌ .board-head 48: h1 “사과는 왜 떨어질까?” 카드 판      노트로 돌아가기 ┐
│ .board (종이, 스크롤 영역, 줄 친 바탕 옅게)                              │
│    ( 사과는 왜 떨어질까? ) ──── ┌ 달은 왜 안 떨어질까? ┐ ──── ┌ 우주정거장… ┐  │
│     연필 타원 말풍선         \   │ 지구가 달도 끌어…     │       │ 아직 적지 않았어요 │ │
│                              \  └──────────────────┘       └─ ─ ─ ─ ─ ─┘    │
│                               ── ┌ 깃털은 왜 천천히… ┐ ──── ┌ 질량과 무게 ┐       │
│                               ┄┄ ╭ 어긋난 가지 ╮ (점선 상자, -1.5° 기울임)        │
└──────────────────────────────────────────────────────────────────────┘
```

- `#board { height: 100dvh; display: grid; grid-template-rows: 48px minmax(0, 1fr); background: var(--desk); padding: 12px }`, `.board { overflow: auto; background: var(--paper) (+ 노트와 같은 줄, 불투명도 반) ; border-radius: 3px }`. 판이 화면보다 크면 `.board` 안에서만 스크롤한다(문서는 가로로 넘치지 않는다).
- 자리: v7 `board.js`의 `place()`를 `note.js`에 붙여 넣되(드래그로 옮긴 자리 `b.x/b.y`와 `folded`는 뺀다), 간격을 화면에 맞춘다. `col = clamp(300, (W − 96 − 280) / maxDepth, 480)`, `row = clamp(150, (H − 80) / leaves, 240)`(W, H = `.board`의 client 크기). 결과는 `x = 48 + depth·col`, `y = 40 + leaf·row`(부모는 자식들 가운데). 1366×768에서 예시는 폭 약 1250 × 높이 약 650으로 판을 채운다.
- 카드는 HTML(`li.card`, 절대 위치, 배경 없음), 연필 선은 그 뒤의 `svg.pencil` 한 장(7절).

## 3. tree.js: tree-v2에서 무엇이 그대로이고 무엇이 바뀌나

`tree-v2/tree.js`의 1~636행(맨 위부터 `later`까지)과 640~655행(`strand`, `lastOf`, `nextItem`)을 복사한다. 656행부터 끝(화면, 예시, 시험, 연결)은 복사하지 않고 `note.js`에서 다시 쓴다(아래 표에서 "옮겨 씀"은 그 몸통을 붙여 넣고 고치라는 뜻).

| 그대로 (한 글자도 안 바꿈) | 바뀜 |
|---|---|
| `hash` `rng` `f` `lerp` `clamp` `pt` `smooth` `dir` `go` `normal` `gap` `curve` `along` `walk` `path` `hand` `tube` `bark` `leafD` `leaf` `bud` `clump` | `blank()`: `{ title: '', branches: [], seedAt: 0, done: {}, boughs: 0, drawn: [], here: null }` (`notes`, `selected`, `pushing` 대신) |
| `HABITS` `habitOf` `limbFrom` `axisAt` `uOfNode` `build` `shadeItem` `segDist` `segs` `near` `flaw` `shape` `forced` `pickSeed` | `attach(record, …)`: `record.g = g` 바로 앞에 한 줄 `if (record.erased) g.classList.add('erased');` (다시 그려도 지우개 자국 유지) |
| `slot` `draw` `drawItem` `label` `cut` `sprout` `fullSeed` `takeSeed` `seedTo` | `strokeFor(note, answered)`: 맨 앞에 한 줄 `if (note.shared) return drawItem(shadeItem(note.limbs, note.n++, \`s${note.id}\`), answered);` (큰 가지 자리 K개가 다 찬 뒤 뻗은 가지. 9.3) |
| `astray` `drop` `WRONG` `wrong` `topic` `rich` `later` `AGAIN` `AGAIN_UNKNOWN` | `TOPICS`의 열쇠 `'물체는 왜 떨어질까?'` → `'사과는 왜 떨어질까?'`(질문·설명 글은 그대로) |
| `strand`, `lastOf`, `nextItem` (640~655행) | `question`, `explain`, `refresh`, `select`, `section`, `plant`, `push`, `write`, `stray`, `enter`, `reset`, `busy`, `EXAMPLE`, `act`, `play`, `replay`, `crowded`, `fill`, `check`, 연결부: `tree.js`에서 지우고 `note.js`에 옮겨 씀 |

- `strokeFor`가 읽는 노트 필드 이름(`kind: 'seed'|'bough'`, `q`, `n`)은 가지 객체에 그대로 둔다. 그래서 차례표 코드는 바뀌지 않는다.
- `wrong()`, `TOPICS`, 설명 글, `rich()`, `.explain` 마크업과 CSS는 tree-v2 그대로다(미네르바 글 읽기 모양은 손대지 않는다).

## 4. 줄 추적 (가장 중요)

노트는 `<textarea>` 하나다. 줄마다 기록 하나를 둔다. **기록 배열은 언제나 `area.value.split('\n')`과 1:1로 같은 순서다.** 획은 기록에 붙고, 기록은 줄이 글칸 안에서 어디로 가든 같은 객체다. 획의 자리는 차례표에서 꺼낸 순서(획이 생긴 순서)로 정해지고, 줄의 위치와 상관없다. 그래서 가운데에 줄을 끼워도 이미 그린 획은 움직이지 않는다.

```js
// 줄 기록. born 은 생긴 차례(질문보다 늦게 생긴 줄인지 판단).
let seq = 0;
const newLine = (text) => ({ id: ++seq, born: seq, text, rec: null, answered: false, checked: null, fix: null });
// 가지(노트) 객체: { id, title, parent, kind: 'seed'|'bough'|'stray', q, n: 0, shared, limbs, name, last,
//   lines: [newLine('')], gone: [], tags: [], pictures: [],
//   ask: 0, open: null, openAt: 0, answers: [], explained: false, again: false, folded: false }
const lineKey = (s) => s.replace(/^\s*(↳ |- )?/, '').replace(/\s+/g, ' ').trim();   // v7 kinds.js 그대로
```

### 4.1 글이 바뀔 때: `sync(event)`

`area`의 `input`과 `compositionend`에서 부른다. 같은 글이면 아무 일도 하지 않으므로(멱등) 두 번 불려도 된다.

```js
let composing = false;
area.addEventListener('compositionstart', () => { composing = true; });
area.addEventListener('compositionend', (e) => { composing = false; sync(e); settle(); });
area.addEventListener('input', (e) => { if (!composing && !e.isComposing) { sync(e); settle(); } fitSoon(); });

function sync(e) {
  const b = here(), next = area.value.split('\n'), prev = b.lines.map((l) => l.text);
  if (next.join('\n') === prev.join('\n')) return;
  let a = 0;   // 앞에서 같은 줄 수
  while (a < prev.length && a < next.length && prev[a] === next[a]) a++;
  let z = 0;   // 뒤에서 같은 줄 수 (앞과 겹치지 않게)
  while (z < prev.length - a && z < next.length - a && prev[prev.length - 1 - z] === next[next.length - 1 - z]) z++;
  const out = b.lines.slice(a, prev.length - z), added = next.slice(a, next.length - z);
  const kept = out.slice(0, added.length);                 // 앞에서부터 짝지은 줄 = 고친 줄
  kept.forEach((l, i) => { l.text = added[i]; });          // id, 획, 꼬리표 그대로
  out.slice(added.length).forEach((l) => bury(b, l));      // 짝이 없는 옛 줄 = 지운 줄
  const fresh = added.slice(kept.length).map(newLine);     // 짝이 없는 새 줄 = 새 줄 (획 없음)
  b.lines.splice(a, out.length, ...kept, ...fresh);
  if (/^history(Undo|Redo)$/.test(e?.inputType || '')) revive(b, a, a + added.length);
  console.assert(b.lines.length === next.length);
}
```

경우별 결과(모두 `?check`에서 시험한다, 10절):

| 한 일 | 바뀐 구간 | 결과 |
|---|---|---|
| 한 줄 안에서 글자를 고침, 붙여 넣기 한 줄, Tab 들여쓰기(한 줄·여러 줄) | 옛 k줄 → 새 k줄 | 모두 고친 줄. 획 그대로 |
| 줄 끝에서 Enter | 옛 0 → 새 `['']` | 빈 새 줄 하나 |
| 줄 맨 앞에서 Enter | 옛 0 → 새 `['']`(뒤 비교가 원래 줄을 잡는다) | 원래 줄은 아래로 내려가고 획 그대로 |
| 줄 가운데에서 Enter (`abcdef` → `abc`, `def`) | 옛 1 → 새 2 | `abc`가 원래 기록(획 유지), `def`는 새 줄 |
| 가운데 줄에 끼워 넣기 | 옛 0 → 새 n | 새 줄 n개. 아래 줄들은 같은 기록 |
| 줄 하나 지우기(줄 선택 후 Delete) | 옛 1 → 새 0 | 그 기록을 `bury` |
| 다음 줄 맨 앞에서 Backspace로 두 줄 합치기 | 옛 2 → 새 1 | 위 줄이 고친 줄(합친 글), 아래 줄은 `bury` |
| 여러 줄에 걸쳐 선택하고 덮어 쓰기 | 옛 m → 새 k | 앞 min(m,k)줄 고친 줄, 남는 옛 줄 `bury`, 남는 새 줄 새 줄 |
| 여러 줄 붙여 넣기 | 옛 1 → 새 1+n | 커서 줄은 고친 줄, 나머지 새 줄 n개 |
| 잘라 내서 다른 곳에 붙여 넣기 | 두 번의 입력 | 지움(`bury`) + 새 줄. 옮긴 줄은 새 획을 받는다(옮김은 추적하지 않는다) |

알려진 한계(시안에서 그대로 둔다): 똑같은 글의 줄이 붙어 있으면 어느 쪽이 지워진 것으로 잡힐지 앞뒤 비교가 정한다. 그림은 같아 보여서 문제 삼지 않는다.

### 4.2 줄이 "세어지는" 때: `settle()`

**획은 키를 누를 때가 아니라, 내용이 있는 줄에서 커서가 떠날 때 하나 생긴다.** 커서가 있는 줄은 아무리 고쳐도 세지 않는다. 한글 조합 중에는 아무것도 하지 않는다.

```js
// 부르는 곳: sync 뒤, document 'selectionchange'(활성 요소가 area일 때), area 'blur', 길 바꾸기 전(모두 세기)
function settle() {
  if (composing) return;
  const b = here(), caret = document.activeElement === area ? lineAt(area.selectionStart) : -1;
  b.lines.forEach((l, i) => {
    if (i === caret) return;
    const key = lineKey(l.text);
    if (!l.rec && !l.held && key.length >= 2) commit(b, l);          // 처음 세어짐 → 획 하나
    else if ((l.rec || l.held) && !key) { bury(b, l); b.lines[i] = newLine(''); }  // 내용을 다 지운 줄 = 지운 줄
    else if (l.rec && l.checked !== key) recheck(b, l);              // 고친 줄: 획은 그대로, 사실만 다시 본다
  });
  paintTags();
}
const lineAt = (pos) => area.value.slice(0, pos).split('\n').length - 1;
```

- 세는 기준: `lineKey` 2자 이상. 빈 줄, 공백 줄, `↳ `만 있는 줄은 세지 않는다.
- Enter로 다음 줄로 가면 앞 줄이 세어진다. 방향키·클릭으로 다른 줄로 가도, 글칸을 떠나도(단추를 눌러도) 세어진다. 화면을 바꿀 때(`#/board`, 다른 노트)는 커서 줄까지 모두 센다.
- 붙여 넣은 여러 줄은 붙여 넣는 순간 커서가 없는 줄이 위에서부터 차례로 세어진다(획 n개가 대기열로 차례차례 그려진다. 1.5초 넘게 밀리면 tree-v2 `attach`의 빠른 그리기). 커서가 남은 마지막 줄은 떠날 때 센다.
- 한글: `compositionstart`~`compositionend` 사이의 `input`은 `sync`도 `settle`도 하지 않는다. 조합을 끝내는 Enter는 `keydown`에서 `e.isComposing || e.keyCode === 229`이면 우리 처리(들여쓰기 이어 쓰기)를 건너뛴다. 조합이 끝나면 `compositionend`가 한 번 맞춘다.

### 4.3 세어진 줄: `commit(b, l)`

```js
function commit(b, l) {
  l.answered = Boolean(b.open) && l.born > b.openAt && !l.text.trim().endsWith('?') && lineKey(l.text).replace(/\s/g, '').length >= 4;
  if (l.answered) { l.asked = b.open; b.open = null; }       // 한 질문에 답 하나
  if (b.kind === 'stray') { l.held = true; l.checked = lineKey(l.text); return; }   // 어긋난 가지는 합치기 전에 자라지 않는다(8.3)
  l.rec = strokeFor(b, l.answered);   // tree-v2 그대로: 씨앗 노트 답 → 줄기, 그냥 줄 → 뿌리, 큰 가지 노트 → 그 가지
  b.last = l.rec;
  strand(l.rec, true);
  recheck(b, l);
  if (l.answered) answered(b, l);     // tree-v2 write()의 답 처리: answers.push, ask++, after 번째면 later(explain, 900) 아니면 later(question, 900)
}
```

### 4.4 고친 줄과 지운 줄

- **고친 줄:** 획, 잎눈(답 표시), 꼬리표, 파란 줄기 모두 그대로. 다시 세지 않는다. 커서가 떠날 때 `recheck`만 한다(8.1).
- **지운 줄 `bury(b, l)`:** 획이 있는 줄이면 `l.rec.erased = true; l.rec.g.classList.add('erased')`, 그 줄의 점선 어긋난 가지(`l.fix?.dashed`)도 같이 `erased`. 기록은 `b.gone.push(l)`에 남긴다. 꼬리표는 줄을 못 찾으므로 숨는다(지우지 않는다). 획이 없던 줄은 그냥 버린다.
- **지우개 자국:** 획을 없애지 않는다. 같은 자리에 아주 옅게 문질린 연필 자국으로 남는다.

```css
.s.erased { opacity: .16; filter: url(#rub); transition: opacity .5s ease-out; }
.s.erased .node { fill: none; }   /* 잎눈의 종이색 채움이 다른 획을 가리지 않게 */
@media (prefers-reduced-motion: reduce) { .s.erased { transition: none; } }
```

```html
<!-- index.html, svg#tree 안 맨 앞 -->
<defs><filter id="rub" x="-10%" y="-10%" width="120%" height="120%">
  <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="3" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" xChannelSelector="R" yChannelSelector="G"/>
  <feGaussianBlur stdDeviation=".35"/>
</filter></defs>
```

- **새 줄은 늘 새 획:** 차례표의 다음 항목을 꺼내므로 지운 자리를 다시 쓰지 않는다. 지운 줄과 같은 글을 다시 타이핑해도 새 획이다.

### 4.5 되돌리기(Ctrl+Z)와 다시 하기

- 글칸을 프로그램으로 바꿀 때도 되돌릴 수 있게 v7의 `type(from, to, text)`(`execCommand('insertText')`, 실패하면 `setRangeText` + `sync`)만 쓴다. `area.value =`는 노트를 열 때만 쓴다(그때 되돌리기 기록이 비는 것은 받아들인다).
- `revive(b, from, to)`: 입력 종류가 `historyUndo` 또는 `historyRedo`일 때만. 바뀐 구간에서 획이 없는 줄마다, `b.gone`에서 `lineKey`가 같은 가장 최근 기록을 찾아 그 기록으로 바꿔 끼운다(`text`는 지금 글로). 찾은 기록의 `erased`를 풀고 `g.classList.remove('erased')`, 점선 어긋난 가지도 풀고, `b.gone`에서 뺀다.
- **결과:** 줄을 지우고 Ctrl+Z → 그 획이 같은 자리에서 다시 진해진다(새 획 없음, 잎눈과 꼬리표도 돌아온다). Ctrl+Y(다시 하기)로 다시 지우면 다시 지우개 자국. 새 줄을 써서 세어진 뒤 Ctrl+Z로 그 줄을 없애면 그 획은 지우개 자국이 되고, 다시 하기로 되살아난다.
- 되돌리기가 글을 조금 다르게 돌려주어 `lineKey`가 맞지 않으면 그 줄은 새 줄로 남고, 떠날 때 새 획을 받는다(시안의 한계로 적어 둔다).

## 5. tree.css 수정

tree-v2 `tree.css`를 복사한 뒤:

- **그대로:** `@font-face`, `:root` 토큰, `*`, `[hidden]`, `body`, `button`, `:focus-visible`, `#tree` 글자 규칙, `.notes li.explain` 4줄(선택자만 `.explain`으로: `.explain { margin: 0 0 var(--lh) 20px; padding: 0 0 0 14px; border-left: 1px solid rgb(122 94 69 / .45); font: 14px/var(--lh) var(--voice); color: var(--sepia) }`, `p`, `.who`, `dfn` 그대로), `.s path…` 그리기 애니메이션, `.s .node`, `#strand`, `@keyframes`, 움직임 줄이기 블록.
- **지움:** `.right`, `.tools`(새 값으로), `.notes …`, `.mk`, `li.*`, `.q`, `.fix`, `#ask`, `#where`, `#write`, `.under`, `#full`, `@media (max-width: 760px)`.
- **더함:** 2절의 배치, 4.4의 지우개, 6절 꼬리표, 7절 판. `textarea { display: block; width: 100%; resize: none; overflow: hidden; border: 0; padding: 0; background: none; font: var(--fs)/var(--lh) var(--hand); color: var(--lead); min-height: calc(var(--lh) * 8) }`, `.mirror`는 같은 글꼴·폭, `position: absolute; visibility: hidden; white-space: pre-wrap; overflow-wrap: anywhere`.

## 6. 노트 화면 (note.js)

### 6.1 조각과 순서

`.page > .sheet`: `h1`(가지 이름, `textContent`) → `textarea#area`(`aria-label="“{이름}” 노트"`, `spellcheck="false"`) → `.mirror`(`aria-hidden`) → `.ladder` → `details.explain`(설명이 있을 때) → `.sketches` → `.attach` → `.tags`(여백 칸) → `p.sr[aria-live=polite]`(쪽지 도착 알림, v7 `arrivals` 글).

### 6.2 경로(breadcrumb)와 새 가지

- `nav.crumbs[aria-label=위치] > ol`: `카드 판`(`#/board`) › 줄기부터 지금 가지의 부모까지 링크 › 지금 가지(`aria-current="page"`, 링크 아님). 긴 이름은 `max-width: 14em` 말줄임.
- 오른쪽: 글자 단추 `꼬리표로 가기`(첫 보이는 쪽지 `summary`, 없으면 글칸), `질문으로 가기`(`.ladder`의 첫 단추), 폼 `[새 가지: 더 알고 싶은 것…][뻗기]`(`label.sr`, `autocomplete=off`, `maxlength=200`, 입력 200px×32). 뻗기: 지금 가지의 자식을 만들고(`push`, 9.3), 그 노트로 간다. 빈 칸이면 아무 일도 없다.

### 6.3 쓰기, 들여쓰기, 키보드

- v7 `indentLines`, `carryIndent`, `type`을 그대로 붙여 넣는다. Tab/Shift+Tab 들여쓰기(`↳ ` 붙임), 들여 쓴 줄에서 Enter는 같은 들여쓰기로 이어 쓴다. 둘 다 `type()`이라 Ctrl+Z가 된다.
- **Esc 한 번:** 다음 한 번의 Tab/Shift+Tab은 들여쓰기 대신 초점을 옮긴다(`tabOut = true`, 다른 키를 누르면 풀림, `.foot` 안내가 `Tab 다음 칸으로`로 바뀜). **Esc 두 번:** `카드 판` 링크로 초점. 노트의 Tab이 들여쓰기라서 갇히지 않게 하는 길이다.
- **Alt+↓:** 커서 줄 이상에서 가장 가까운 보이는 쪽지의 `summary`로(v7). 쪽지 `summary`에서 Esc: 열려 있으면 닫고, 닫혀 있으면 글칸의 그 줄 끝으로(줄 기록 id로 찾는다).
- 파란 줄기(`strand`): 커서 줄의 획(`selectionchange`), 쪽지에 마우스를 올리거나 초점이 가면 그 줄의 획. 지운 획이거나 아직 안 세어진 줄이면 가지의 `last`.

### 6.4 질문 사다리 (노트 아래에 합침, 상자 없음)

```html
<div class="ladder" aria-live="polite">            <!-- 글칸 바로 아래, 같은 --lh 격자, 테두리·배경 없음 -->
  <p class="ask"><small>미네르바</small> 그때 물체는 어느 방향으로, 어떤 빠르기로 움직였나요?</p>
  <div class="under"><button>답 적기</button><button>다른 질문</button><button>접어 두기</button></div>
</div>
```

- 글: `--voice` 14px, `--sepia`, 들여 쓰기 20px(내 줄의 다음 줄처럼 보인다). 답은 따로 칸이 없다. **질문이 뜬 뒤에 생긴 줄이 처음 세어질 때 그 답이 된다**(4.3 규칙). 노트 맨 끝이 아니어도 된다.
- `답 적기`: 글칸 끝으로 커서. 마지막 줄에 글이 있으면 `type(len, len, '\n')`로 빈 줄을 하나 만든다(이것만이 내 글을 건드리는 동작이고, 내가 눌렀을 때만, Ctrl+Z 가능).
- `다른 질문`: tree-v2 `otherQuestion`. `접어 두기`: `b.folded = true` → `.ladder`에 `미네르바의 질문 보기` 단추 하나만. 답하기를 강요하지 않는다.
- `question(b)`: tree-v2 몸통 그대로, 끝에서 `refresh()` 대신 `paintLadder()`, 그리고 `b.openAt = seq`. 씨앗 노트가 다 차면(`fullSeed`) 묻지 않는다. 큰 가지 자리가 다 차서 `shared`인 가지도 묻는다.
- 답한 줄의 여백 칸에는 그 질문을 작은 글로 남긴다(`p.asked`, `--voice` 12px, `--sepia`, 불투명도 .8, 한 줄 말줄임, 상호작용 없음). 사다리가 노트 안으로 들어왔다는 것이 여기서 보인다.
- `#hint`(다음 잎눈 점선): tree-v2 `refresh`의 그 부분을 `paintLadder`에서 그대로.

### 6.5 미네르바의 설명

- 시점과 글: tree-v2 그대로(`after` 번째 답 뒤 `later(explain, 900)`, 내 답 요약 문단 + `TOPICS[..].explain` + 다음 질문 `AGAIN`). 설명은 획을 만들지 않는다.
- 놓는 곳: 노트 글칸 안이 아니라 `.ladder` 바로 아래 `details.explain[open]`. `summary`는 `미네르바의 설명`(tree-v2 `.who` 글자 모양). 안의 `p`, `dfn`, CSS는 tree-v2 `li.explain`과 같다(읽기 모양 그대로). 그래서 순서는 내 줄들 → "방금 설명을 이제 내 말로…" 질문 → 설명.
- `AGAIN`에 답한 줄이 세어지면 `open = false`(접힘, 다시 열 수 있음). 노트 하나에 설명은 한 번.
- 붙을 때 `.page`를 스크롤해 설명 첫 줄이 보이게(tree-v2 `explain`의 스크롤 식을 `.page`에).

### 6.6 여백 칸 쪽지 (꼬리표)

쪽지 = `{ id, line: 줄 기록, kind, text, hook?, chat: [], open }`. 줄 기록 객체를 직접 잡으므로 글을 고쳐도 같은 줄을 따라간다(v7처럼 글을 비교하지 않는다). 줄이 `b.lines`에 없으면(지움) 숨기고, 되살아나면 다시 보인다.

| kind | 누가, 언제 | 접힌 줄 | 펼친 몸 |
|---|---|---|---|
| `fix` | 미네르바, 사실이 틀린 줄이 세어지거나 고쳐졌을 때(8.1) | `미네르바` + 바로잡기 글 첫 줄 | 전문 + `지우기` / `내 말로 고쳐 쓰기`(→ 입력칸 + `합치기`). 기본으로 펼침 |
| `ask` | 호문쿨루스, `호문쿨루스 부르기` | `호문쿨루스` + 질문 | 썰 한두 문장(`hook`), 답 칸(Enter 보내기, Shift+Enter 줄), 대화, `가지로 키우기`, `지우기` |
| `help` | 미네르바, `미네르바에게 묻기` | `미네르바` + 내 첫 말 20자(없으면 "이 줄에서 막혔나요?") | 대화, 입력칸, `지우기` |

- 모양: `details.tag > summary`: 높이 `--lh`, `--voice` 13px, 앞에 누가(12px, 미네르바 `--sepia`, 호문쿨루스 `--lead-soft`), 글은 한 줄 말줄임, 배경 없음. 글줄 끝에서 쪽지까지 연필 점선 하나(`::before`, `border-bottom: 1px dotted var(--lead-soft)`, 폭 20px). 몸: `padding: 4px 0 8px 12px; border-left: 1px solid` 같은 색 .45, 종이색 배경. 카드, 그림자, 둥근 모서리 없음. 사용자 글은 모두 `textContent`.
- 자리 `fit()`: v7 `fit()`을 옮겨 쓴다. 글칸 높이를 내용만큼, 거울에 그 줄 앞까지의 글을 넣어 줄 위치를 재고 `top`을 준다. 겹치면 아래로 밀고, 밀린 끝이 글칸보다 아래면 글칸 높이를 늘린다. 줄 번호는 `b.lines.indexOf(tag.line)`. 보이는 쪽지 수는 제한하지 않는다(예시 크기에서 넘치지 않는다). `fitSoon = () => requestAnimationFrame(fit)`, 창 크기 변경, 쪽지 열고 닫기, `document.fonts.ready` 뒤에도 부른다.
- 쪽지를 다는 줄: 커서 줄(내용이 없으면 위로 가장 가까운 내용 있는 줄, 없으면 첫 줄). 아직 안 세어진 줄이면 그 자리에서 `commit`한다(부르면 센다). 줄이 하나도 없으면 `.foot`의 상태 글 "먼저 한 줄 적어 주세요"(`role=status`).
- 가짜 글: `HOMUNCULUS = { '사과는 왜 떨어질까?': ['사과는 정말 뉴턴의 머리에 떨어졌을까요?', '뉴턴은 정원에서 떨어지는 사과를 보았다고 말했어요. 머리에 맞았다는 이야기는 나중에 붙었어요.'], '달은 왜 안 떨어질까?': ['달에서 사과를 놓으면 어떻게 떨어질까요?', '달의 중력은 지구의 약 6분의 1이에요.'], '깃털은 왜 천천히 떨어질까?': ['빗방울이 깃털처럼 떨어진다면 무엇이 달라질까요?', '작은 빗방울은 공기 저항 때문에 초속 몇 미터를 넘지 못해요.'] }`, 그 밖에는 `[\`“${cut(줄, 12)}”, 늘 그럴까요?\`, '']`. 내 답에는 600ms 뒤 `왜 그렇게 생각했어요?`. `MINERVA_HELP = ['무게가 다르면 어떻게 될지 상상해 봐요.', '그 생각이 맞다면 어떤 장면에서 확인할 수 있을까요?', '방금 적은 말에서 가장 자신 없는 낱말은 무엇인가요?']`를 차례로.
- `가지로 키우기`: 그 질문을 이름으로 지금 가지의 자식을 만들고(`push`) 그 노트로 간다. 쪽지는 남는다.
- 지우기는 모두 두 번 누르기(첫 번째에 글이 `한 번 더 누르면 지워져요`로 바뀌고 3초 뒤 돌아옴, tree-v2 `처음부터`와 같은 방식). `confirm` 없음.

### 6.7 사진과 그림

- `.foot`의 `사진 붙이기`: 숨긴 `input[type=file][accept=image/*]`. 글칸에 이미지 붙여 넣기와 종이에 끌어 놓기도(v7 `onpaste`/`ondrop`). v7 `shrink()`를 그대로(`createImageBitmap` + 캔버스, file://에서 동작). `그리기`: v7 `drawingPad()` 그대로(펜, 지우개, 640×384).
- 붙이기 전 `.attach`: 미리보기(또는 그림판) + 설명 입력(`aria-label="설명"`) + `붙이기`/`그만두기`(v7 `openAttach`, 서버 대신 `b.pictures.push({ src, caption, kind })`). Esc는 `카드 판` 링크로 초점만.
- `.sketches > figure`: `img`(`alt` = 설명 또는 "사진"/"그림", `width`/`height`는 원래 크기, CSS `max-width: 100%; max-height: calc(var(--lh) * 8); height: auto`), `figcaption` 설명 + 두 번 누르는 `지우기`. 그림의 위아래 여백은 `--lh` 배수로 줄 격자를 지킨다.
- 사진과 그림은 획을 만들지 않는다(나무는 내 말로 적은 줄에서만 자란다).

### 6.8 .foot

왼쪽: `사진 붙이기`, `그리기`, `호문쿨루스 부르기`, `미네르바에게 묻기`(글자 단추). 오른쪽: `span[role=status]`(상태 글) + 안내 `Tab 들여쓰기 · Alt+↓ 이 줄의 쪽지 · Esc 나가기`(`kbd`). 어긋난 가지 노트에서는 왼쪽 맨 앞에 `이해했어요, 나무에 합치기`(8.3).

## 7. 카드 판 (종이 마인드맵)

- **그리는 도구:** 나무와 같은 `hand(pts, r, w)`. 판은 움직이지 않으므로 `pathLength="1"`을 떼고 쓴다: `const still_ = (svg) => svg.replaceAll(' pathLength="1"', '')`(그리기 애니메이션 규칙이 `.s` 안에만 걸리므로 판의 `svg.pencil`에는 `.s`를 쓰지 않는다). 난수는 `rng(hash(\`card${id}\`))`라 다시 그려도 같은 모양.
- **카드 상자:** 네 변을 따로 `hand`(각 변 양끝을 1~3px 지나치게, 모서리마다 r로 ±1.5px 흔듦), 굵기 1. 줄기 카드는 상자 대신 연필 타원 말풍선: 중심 둘레 22점(가로 반지름 `w/2 + 18`, 세로 `h/2 + 14`, 점마다 반지름 ×(.97~1.03)), 끝을 시작점 너머 2점 더 이어 닫히지 않은 손 타원.
- **잇는 선:** 부모 오른쪽 가운데 → 자식 왼쪽 가운데의 3차 곡선(v7 `arrange`의 `pull`)을 12점으로 뽑아 `hand(pts, r, 1)`. 어긋난 가지는 같은 선을 `class="stray"`(CSS `stroke-dasharray: 3 5`)로, 상자도 점선, `rotate: -1.5deg`, 위에 `어긋난 가지` 작은 글(v7 `.stray-label`, `--sepia`).
- **카드 내용 (`li.card`):** `h2 > a[href=#/note/<id>]`(가지 이름, 두 줄 말줄임, 누르면 그 노트), 미리보기 `p.preview`(노트 첫 두 줄, `white-space: pre-line`, 두 줄 말줄임, `--hand` 14px, `--lead-soft`), 비었으면 `p` `아직 적지 않았어요` + 상자 연필 불투명도 .45(점선은 어긋난 가지만 쓴다). 크기: 너비 240(줄기 280), 최소 높이 84, 안쪽 여백 12/16.
- **새 가지:** 카드 오른쪽 위 `button.add` `+ 가지`(`aria-label="“{이름}”에서 새 가지"`). 누르면 카드 아래에 입력칸(`placeholder="더 알고 싶은 것…"`), Enter 뻗기(`push`, 판에 머문다, 새 카드 링크로 초점), Esc나 빈 칸이면 그만두기. 한글 조합 Enter는 건너뛴다.
- **다시 그리기:** 판을 열 때, 가지가 생길 때, `.board` 크기가 바뀔 때(`ResizeObserver`) 카드 자리 → 크기 재기(`offsetWidth/Height`) → `svg.pencil` 문자열 한 번에(`innerHTML`, 숫자와 고정 속성만).
- **빈 판:** 가지가 없으면(처음부터 뒤) `p` `아직 심은 궁금증이 없어요.` + 링크 `노트에서 하나 심기`.
- `.board-head`: `h1`(줄기 이름 + ` 카드 판`), 링크 `노트로 돌아가기`(마지막에 연 노트).
- 판은 그리기 움직임이 없다. 움직이는 것은 나무 하나다.

## 8. 어긋난 것

### 8.1 사실이 틀린 줄 → 점선 어긋난 가지

- `recheck(b, l)`: `l.checked = lineKey(l.text)`, `fix = wrong(l.text)`(tree-v2 정규식).
  - `fix`가 있고 `l.fix`가 없으면: tree-v2 `stray()`의 그림 부분 그대로 `shape = astray(l.rec.end)`, `l.fix = { dashed: draw(shape.dashes, 140, { delay: … }), shape, tag }`, 여백 칸에 `fix` 쪽지(펼침).
  - `fix`가 없고 `l.fix`가 열려 있으면(내가 그 줄을 맞게 고쳐 씀): `합치기`와 같은 그림 처리(실선 `shape.solid` 그리고 점선 `drop`), 쪽지는 `p.asked` 모양의 `고쳐 썼어요` 한 줄로 바뀐다. 줄은 더하지 않는다.
- `지우기`(쪽지): 점선을 `drop`(tree-v2처럼 사라짐. 지우개 규칙은 내 줄의 획에만), 쪽지를 없앤다. 내 줄은 그대로 둔다(AI가 내 글을 지우지 않는다).
- `내 말로 고쳐 쓰기` → `합치기`: 입력 글이 또 `wrong`이면 쪽지 글만 `아직 그대로예요. …`(tree-v2). 아니면 그 줄 끝에 `type(end, end, \`\n  ↳ ${text}\`)`. `sync`가 만든 새 줄 기록에 `rec = draw(shape.solid, 360, { end: l.rec.end, trail: l.rec.trail })`, `checked = lineKey(text)`(차례표를 쓰지 않는다. tree-v2 합치기 획), 점선은 360ms 뒤 `drop`. 틀린 줄 자체는 남는다. 지우고 싶으면 내가 지운다(그러면 지우개 자국).
- 틀린 줄을 지우면 그 획과 점선이 함께 지우개 자국, 쪽지는 숨김. Ctrl+Z로 함께 돌아온다.

### 8.2 줄 글의 출처와 검색

없다. 가짜 미네르바는 `WRONG` 네 가지만 안다(시안의 한계).

### 8.3 어긋난 가지(가지 하나)

- `kind: 'stray'` 가지는 판에서 점선. 노트는 같은 화면이지만 그 줄들은 세어도 획이 없다(`held`). 나무에는 부모 가지 `last` 끝에 `astray` 점선 하나만 있다.
- `.foot`의 `이해했어요, 나무에 합치기`: 점선 `drop` → `kind = 'bough'` → `push`의 나무 부분(자리 받기, 첫 마디, 이름) → `held` 줄을 위에서부터 차례로 `strokeFor`. 판의 선과 상자가 실선으로 바뀐다.
- 호문쿨루스 대화에서 막힌 곳을 단추로 남겨 어긋난 가지를 만드는 흐름(CLAUDE.md의 현재 구현)은 이 시안에 넣지 않는다. 예시에 처음부터 하나 있다.

## 9. 상태, 심기, 뻗기, 예시

### 9.1 상태

`state`(tree.js `blank()`) + `geo`(tree-v2 그대로) + `note.js`의 `let here = () => state.branches.find(b => b.id === state.here)`. 노트를 열 때 `area.value = b.lines.map(l => l.text).join('\n')`. 저장, 새로 고침 뒤 유지, 되돌리기 기록의 노트 간 유지는 없다.

### 9.2 심기 `plant(title)`

tree-v2 `plant` 몸통(`pickSeed`, `shape`, `sprout`, 씨앗 이름 `label`) + 가지 객체 `{ kind: 'seed' }`를 `state.branches`에 넣고 `#/note/<id>`. 빈 상태(처음부터 뒤): 노트 화면 `h1` 자리에 `label` `심을 궁금증` + 입력칸(`placeholder="궁금한 것 하나 (예: 사과는 왜 떨어질까?)…"`), Enter 심기. 나무 칸은 tree-v2 `#empty` 글.

### 9.3 뻗기 `push(title, parent, kind = 'bough')`

tree-v2 `push` 몸통(`seedTo`, `limb.first`, 이름 `label`)에 `parent`를 더한다. 나무의 큰 가지 자리는 깊이와 상관없이 뻗은 순서대로 `geo.slots[q]`를 받는다(손자 가지도 큰 가지 하나). `state.boughs >= geo.slots.length`면 `shared = true`, `limbs` = 부모의 `[main, arm]`(부모가 씨앗이면 `geo.roots`), 이름 표시 없음 → 그 줄들은 고정 40자리 빗금만 진하게 한다(3절 `strokeFor` 한 줄). 화면에 "자리가 없어요" 같은 글은 띄우지 않는다. `kind: 'stray'`면 나무 부분을 건너뛰고 8.3의 점선만.

### 9.4 처음 열 때 예시 (`PRELOAD`)

`note.js` 맨 끝: `?empty`가 없으면 `still = true`로 아래 단계를 바로 적용하고(그리기 움직임 없이 다 그려진 채로), `still`을 되돌린 뒤 `#/note/<줄기>`를 연다. 각 단계는 사용자가 할 때와 같은 함수(`plant`, `push`, 줄 끝에 `type`으로 쓰고 `settle`)를 거친다. 그래서 예시도 같은 규칙으로 자란 나무다. `?seed=N`이면 그 씨앗, 아니면 열 때마다 다른 나무(의도 문서: 심을 때마다 다르다).

```js
const PRELOAD = [
  ['plant', '사과는 왜 떨어질까?'],
  ['line', '나무에서 사과가 떨어지는 걸 봤다.'],                                  // 답1 → 줄기
  ['line', '사과는 뉴턴 머리에 떨어졌다.'], ['erase', '사과는 뉴턴 머리에 떨어졌다.'], // 지우개 자국 보이기
  ['line', '손을 놓으면 연필도 바닥으로 간다?'],                                   // 뿌리
  ['line', '곧장 아래로, 무거운 물체가 먼저 떨어진다.'],                           // 답2 + 어긋난 가지
  ['rewrite', '공기만 없으면 무거운 것도 가벼운 것도 같이 떨어진다.'],             // 합치기
  ['line', '지구가 무언가를 끌어당기는 것 같다.'],                                 // 답3 → 설명
  ['line', '지구가 질량 있는 것을 당기는데, 무거우면 그만큼 움직이기도 어려워서 결국 다 같이 떨어진다.'], // 내 말로 다시
  ['line', '  ↳ 빗방울도 돌멩이도 다 아래로 간다?'],
  ['line', '공기가 없으면 깃털과 쇠공이 같이 떨어질 것 같다. 달에서 해 본 실험이 있다.'], // 답4
  ['tag', 'ask', '나무에서 사과가 떨어지는 걸 봤다.'],                             // 호문쿨루스 쪽지
  ['sketch'],                                                                       // 그림 하나(아래)
  ['push', '달은 왜 안 떨어질까?', 0],
  ['line', '지구가 달도 끌어당기긴 할 것 같다.'],
  ['line', '옆으로 아주 빨리 움직여서 떨어지는 만큼 비껴 간다.'],
  ['line', '아주 세게 던진 공은 땅이 둥글어서 계속 빗나갈 것 같다.'],             // 답3 → 설명
  ['line', '  ↳ 달은 계속 떨어지는 중인데 옆으로 가는 속도 때문에 지구를 돈다.'],
  ['push', '우주정거장에서는 왜 뜰까?', '달은 왜 안 떨어질까?'],                    // 빈 노트
  ['push', '깃털은 왜 천천히 떨어질까?', 0],
  ['line', '공기가 깃털을 받쳐 준다.'],
  ['line', '뭉치면 공기를 덜 받아서 빨리 떨어질 것 같다.'],                        // 답2 → 설명
  ['line', '빨라질수록 공기 저항이 커져서 무게와 같아지면 더는 안 빨라진다.'],
  ['tag', 'help', '뭉치면 공기를 덜 받아서 빨리 떨어질 것 같다.', '종단 속도가 뭔지 아직 헷갈려'],
  ['push', '질량과 무게', '깃털은 왜 천천히 떨어질까?'],                            // 빈 노트
  ['stray', '누가 처음 말했나', 0],
  ['line', '피사의 탑 이야기는 제자가 쓴 전기에만 나온다.'],
  ['select', 0],
];
```

- `0`은 줄기, 글은 그 이름의 가지. 단계 사이의 질문은 `still`이라 `later`가 곧바로 연다(답 판정이 예시 순서대로 맞는다). 예시 끝의 줄기 노트에는 다음 질문이 열려 있다.
- `['sketch']`: 캔버스 320×200에 연필색 2px로 사과(원 + 꼭지 + 잎)와 아래로 떨어지는 점선 세 개를 그려 `toDataURL('image/png')`, 설명 `사과가 떨어지는 길`.
- `['erase', text]`: 그 줄을 `type`으로 지운다(4.4 경로 그대로).
- **연표(`TIMELINE`, 고정):** `기원전 350년경` 아리스토텔레스, 무거운 것이 더 빨리 떨어진다고 봄 / `1589년경` 갈릴레이, 피사의 탑 낙하 실험(제자의 전기에 전함) / `1638년` 갈릴레이 『새로운 두 과학』, 낙하의 보편성 / `1687년` 뉴턴 『프린키피아』, 만유인력 / `1915년` 아인슈타인, 일반 상대성 이론 / `1971년` 아폴로 15호, 달에서 망치와 깃털. 각 항목에 관련 가지 이름 목록(`at`)을 두고, 지금 가지에 해당하면 `--lead`, 아니면 `--lead-soft`. 모양: `ol.timeline`, 왼쪽에 연필 세로선(`hand`로 그린 작은 SVG, 장식 `aria-hidden`)과 눈금, 해 `--voice` 13px `font-variant-numeric: tabular-nums`, 사건 `--hand` 14px, 줄 26px. 해는 내용이지 개수나 점수가 아니다.
- `.left .tools`: `다시 그려 보기`(tree-v2 `replay`, 지운 획은 지운 채로), `처음부터`(두 번 누르기, 빈 상태로), `예시로 되돌리기`(처음부터 + `PRELOAD`).

## 10. 가짜이거나 줄인 것 (시안의 한계, 일부러)

- AI 전부: 미네르바 질문·설명은 `TOPICS`, 틀린 사실은 `WRONG` 정규식, 대화 답은 고정 목록, 호문쿨루스는 `HOMUNCULUS`. 출처, 웹 검색, 아카식 레코드 수집, 잉그리스 정리는 없다. 연표는 고정 자료.
- 저장 없음(새로 고침하면 예시로 돌아감). 노트를 바꾸면 그 노트의 Ctrl+Z 기록이 비어진다.
- 사다리의 `모르겠어요`(힌트·고르기), `건너뛰기`, `그 말이 아니야`는 넣지 않는다(`다른 질문`, `접어 두기`만).
- 판: 끌어 옮기기, Alt+방향키 옮기기, 접기, 썰 표시·잉그리스 클립 없음. 자리는 자동.
- 줄을 잘라 옮기면 새 획(옮김 추적 없음). 같은 글의 이웃 줄은 정체가 바뀔 수 있음. 되돌리기는 글이 정확히 같을 때만 같은 획을 되살린다.
- 그림판은 포인터 전용(그리기는 본래 손 동작). 붙인 사진은 메모리의 data URL.
- 씨앗(줄기) 하나만. 숲, 뿌리 화면 없음. 700px 미만은 확인하지 않는다.

## 11. ?check 자체 시험

`?check`이면 예시 대신 시험을 돌리고 끝에 `check ok` 또는 `check failed`를 콘솔에 찍는다. `still = true`, 씨앗 7 고정.

1. **줄 추적(4.1 표 전부):** 글칸에 직접 `area.value`를 바꾸고 `sync({ inputType })`를 부르는 작은 도우미로, 각 경우 뒤 `id` 배열과 `rec` 유무를 기대값과 비교. 예: `['가','나','다']`(모두 세어짐) → 가운데 줄 고침 → id 셋 그대로, 획 수 그대로. `나` 지움 → `나`의 `rec.erased === true`, `#strokes`의 `g` 수 그대로. `historyUndo`로 되살림 → 같은 id, `erased` 풀림, `g` 수 그대로. 세 줄 붙여 넣기 + `settle()` → 새 획 2(커서 줄 제외), 커서를 옮긴 뒤 3.
2. **키 입력마다 획이 생기지 않음:** 커서 줄에 한 글자씩 20번 `sync` → `state.drawn.length` 그대로. 줄을 떠난 뒤 +1.
3. **한글 조합:** `composing = true`로 `sync`/`settle` 호출 → 아무 변화 없음. `compositionend` 뒤 한 번만 맞춤.
4. **획이 움직이지 않음:** `PRELOAD`를 적용한 뒤 `#strokes`의 각 `g`와 `outerHTML`(`style`, ` erased` 빼고)을 적어 두고, 줄 고치기·끼워 넣기·지우기·되돌리기·뻗기를 섞은 30단계 뒤에도 같은 요소·같은 문자열.
5. **같은 씨앗 같은 결과:** `PRELOAD` 두 번 → `#strokes` 문자열(`style` 빼고)이 같다.
6. tree-v2 `check()`의 많은 씨앗 검사(921~932행: 505개 `shape` + `flaw`, 안전값 2% 이하)를 그대로 옮긴다.

## 12. 확인 목록

1. `docs/design/notebook-v1/index.html` 더블클릭(Chrome, Edge, Firefox): 콘솔 오류 0, 로컬 파일만. `?check` → `check ok`.
2. **처음 화면이 꽉 참:** 1366×768과 1920×990에서 찍는다(agent-browser, file:// 주소, `?seed=123`). 노트: 왼쪽에 자란 나무(줄기, 큰 가지 넷, 뿌리, 점선 어긋난 가지 하나, 지우개 자국 하나)와 연표 여섯 줄, 오른쪽에 줄 친 종이가 화면 끝까지, 여백 칸에 질문 글과 쪽지들, 아래에 열린 질문과 접힌 설명, 그림 하나. 판(`#/board`): 카드 여섯 장이 판의 대부분을 채우고, 줄기는 연필 타원, 빈 카드 둘은 옅고, 어긋난 가지는 점선.
3. **가로 넘침 없음:** 폭 1366, 1100, 900에서 두 화면 모두 `document.documentElement.scrollWidth <= innerWidth`. 900에서 글칸 ≥ 500px, 쪽지가 종이 안에 있다.
4. **줄 추적(손으로):** 가운데 줄 고치기 → 새 획 없음. 가운데에 Enter로 줄 끼우고 쓰다가 다른 줄 클릭 → 새 획 하나, 기존 획 제자리. 줄 지우기 → 그 자리의 획이 아주 옅은 문질린 자국으로 남음. Ctrl+Z → 같은 획이 다시 진해짐, 새 획 없음. Ctrl+Y → 다시 자국. 여러 줄 붙여 넣기 → 줄 수만큼 획이 차례로. 한글 "가나다라마바사" 입력 중에는 획 없음, Enter 뒤 하나.
5. **사다리:** 질문이 글칸 바로 아래 내 줄처럼 있고, 다음에 쓴 줄을 떠나면 잎눈 획과 여백의 질문 글. 줄기 3번째, 달 3번째, 깃털 2번째 답 뒤 설명이 붙고(획 없음), 다음 질문이 "방금 설명을 이제 내 말로…", 거기 답하면 설명이 접힌다. `다른 질문`, `접어 두기`가 된다.
6. **틀린 줄:** `무거운 물체가 먼저 떨어진다`를 쓰고 떠나면 점선 어긋난 가지와 펼친 미네르바 쪽지. `지우기` → 점선만 사라짐. 다시 써서 `내 말로 고쳐 쓰기` → `합치기` → `↳` 줄이 아래에 생기고 실선, 점선 사라짐. 틀린 줄을 맞게 고치고 떠나도 실선으로 합쳐진다.
7. **다른 기능:** Tab/Shift+Tab 들여쓰기와 Ctrl+Z, 사진 붙이기(파일, 붙여 넣기, 끌어 놓기), 그리기, 호문쿨루스 부르기(커서 줄 옆 쪽지, 답, 가지로 키우기 → 새 노트), 미네르바에게 묻기(커서 줄 옆 대화), 경로 링크로 위 가지와 판으로, 새 가지 뻗기. 어긋난 가지 노트에서 `나무에 합치기` → 나무에 큰 가지가 돋고 판의 점선이 실선.
8. **판:** 카드 제목 → 그 노트. 미리보기 두 줄. 빈 카드 `아직 적지 않았어요`. `+ 가지` → 입력 → Enter → 새 카드와 나무의 새 가지(노트로 가면 보임). 창 크기를 바꿔도 연필 선 모양이 같다.
9. **키보드만:** 노트에서 Esc → Tab으로 글칸 밖 → 사다리·쪽지·발 단추. Esc 두 번 → `카드 판` 링크. Alt+↓ → 그 줄의 쪽지, 쪽지에서 Esc → 그 줄 끝 커서. 판에서 Tab으로 카드 제목과 `+ 가지`를 차례로. 모든 초점 고리가 보인다.
10. **움직임 줄이기**(OS 설정): 획, 설명, 지우개 자국이 바로 나타나고 움직이지 않는다.
11. **코드 검색:** `alert(|confirm(|prompt(|fetch(|import |type="module"|localStorage` 0건. 사용자 글(줄, 가지 이름, 설명 입력, 대화)이 `innerHTML`/`insertAdjacentHTML`로 들어가는 곳 0건(`innerHTML`은 숫자만 든 SVG 문자열에만). 화면에 점수, 개수, 진행 표시, 씨앗 번호가 없다.
12. `app/`, `app/data/`가 그대로다.
