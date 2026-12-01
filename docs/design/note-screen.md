# 노트 화면 디자인: 카드 판과 필기장

새싹 화면(`#/sprout/:id`)을 **카드 판**으로, 카드를 연 화면(`#/sprout/:id/:branchId`)을 **필기장 한 쪽**으로 바꾼다.
근거: [의도](../intent/knowledge-garden.md), [스펙 0절](../specs/knowledge-garden.md), [손그림 4](../reference/sketch-4-note.jpg).
구현자는 이 문서에 적힌 것만 만든다. 적히지 않은 것은 만들지 않는다.

## 1. 원칙

- 카드 한 장 = 가지(`branches`) 한 개. 줄기(첫 가지)가 판의 첫 카드다. 새 데이터 종류는 없다.
- 느낌은 종이에서 나온다: 줄 노트, 빨간 여백 줄, 띠지, 메모지, 연필 선. 글꼴이나 그림을 새로 만들지 않는다.
- 쓰는 동안 나무가 자라는 것이 보이도록 **왼쪽 칸(나무, 뿌리)은 두 화면에 계속 보인다**.
- AI는 버튼을 누를 때만 부른다. 자동 호출은 없다. 안 읽은 개수, 알림, 점수는 없다.
- 사용자와 AI 글은 `textContent`(지금의 `el()`)로만 넣는다.

## 2. 화면 구성

`main`에 `className = 'wide'`를 주어 새싹 화면만 화면 폭을 다 쓴다 (다른 화면은 지금처럼 960px).

### 2-1. 판 보기 `#/sprout/:id`

```
┌ Silva ─────────────────────────────────────────────── 내 노트 · 마치기 ┐
│ 사과는 왜 떨어질까            처음 질문: …      정원 [과학    ] [옮기기] │
│ 이름이 자랐어요: "물체를 당기는 힘: 중력"  [이 이름으로] [그대로 둘래요] │
├─ aside 300px (세로 스크롤) ─┬─ board (가로·세로 스크롤, 점 무늬 책상) ──┤
│  [나무 SVG]                 │  ┌──────────┐      ┌──────────┐           │
│  아카식 레코드가 살펴봤어요  │  │사과는 왜  │──────│중력    + │▕띠지       │
│  뿌리: 지식의 척추           │  │떨어질까 + │╲     │질량이 있는│           │
│   1687년 …  [내 말 textarea]│  │▾ 2       │ ╲    └──────────┘           │
│   [마무리하기]               │  └──────────┘  ╲┄┄┄┌┄┄┄┄┄┄┄┄┄┄┐ (점선)    │
│  이 새싹에 쓴 토큰: 9,120   │                   ┆뉴턴 어긋난┆           │
│                             │                   └┄┄┄┄┄┄┄┄┄┄┘           │
└─────────────────────────────┴───────────────────────────────────────────┘
```

- 카드 배치는 Mapify처럼 **왼쪽에서 오른쪽으로 뻗는 마인드맵**. 부모 오른쪽 가운데 → 자식 왼쪽 가운데를 연필색 곡선으로 잇는다.
- 카드 내용: 제목(가지 이름, 링크), 노트 앞 3줄 미리보기, 어긋난 가지면 점선 테두리 + "어긋난 가지" 글자, 띠지(썰)가 있으면 오른쪽 가장자리에 종이 띠지 한 장(숫자 없음, 화면낭독기용 "꼬리표 있음").
- 카드 버튼: `+`(새 가지), 자식이 있으면 `▾ 2` / `▸ 2`(접기/펴기, 숫자는 자식 수).

### 2-2. 카드를 연 보기 `#/sprout/:id/:branchId`

board 자리에 필기장이 들어선다. 머리줄과 aside는 그대로.

```
├─ aside ─────────┬─ notebook (책상 위에 놓인 한 쪽) ─────────────────────────┤
│ [나무: 쓰는 동안 │ ← 판으로   사과는 왜 떨어질까 › 중력                      │
│  잎이 자람]      │ ┌paper (max 720px)───────────────────┐ ┌margin 260px──┐ │
│ 아카식 …         │ │ ┃  중력            (손글씨 제목)      │ │▶? 뉴턴과 사과 ▕│ │
│ 뿌리 …           │ │ ┃─────────────────────────────────  │ │▶? 달은 왜 안… ▕│ │
│ 토큰 …           │ │ ┃ 질량이 있는 물체는 서로 당긴다      │ │┌✎ 미네르바─┐ │ │
│                  │ │ ┃   ↳ 뉴턴이 처음 식으로 썼다         │ ││ 고칠 점… │ │ │
│                  │ │ ┃─────────────────────────────────  │ │└──────────┘ │ │
│                  │ │ 저장됨   Tab 들여쓰기 · Esc 빠져나오기 │ └──────────────┘ │
│                  │ │        [다 썼어요] [막혔어요] [설명할게] │                  │
│                  │ └──────────────────────────────────────┘                  │
│                  │ (저장 안 된 글 안내) [이해했어요, 나무에 합치기]  오류 줄   │
│                  │ 미네르바 대화 / 호문쿨루스에게 설명하기 (열렸을 때만)       │
│                  │ "중력"에서 새 가지 [더 알고 싶은 것] [뻗기]                │
```

- 폭이 1100px보다 좁으면 margin 칸이 paper 아래로 내려간다 (`flex-wrap`).
- 띠지(썰) = 페이지 오른쪽 밖으로 삐져나온 가로 탭. 누르면 그 자리에서 메모지처럼 펼쳐진다 (`<details>`).
- 바로잡기(`branch.correction`) = 살짝 기운 네모 메모지, 머리에 "✎ 미네르바의 메모". 처음부터 펼쳐 둔다.
- 꼬리표는 특정 문장 옆이 아니라 margin 칸에 위에서부터 쌓인다 (문장에 붙이기는 이번에 안 함).

## 3. 상호작용 규칙

판
1. 카드 제목 링크를 누르거나 Enter → `#/sprout/:id/:branchId`. 카드 몸통을 4px 미만으로 움직이고 놓아도 연다.
2. 카드 몸통을 끌면 옮겨지고, 놓을 때 `PUT /api/place`로 저장한다. 끄는 동안 연결선을 `requestAnimationFrame`으로 다시 그린다.
3. 키보드: 제목 링크에 초점이 있을 때 `Alt+화살표` = 20px 이동, 600ms 뒤 저장.
4. 자리를 저장한 적 없는 카드는 자동 배치된다. 부모를 옮기면 자리 없는 자손이 함께 따라간다 (5-2의 `place`).
5. `+` → 그 카드 아래에 입력칸 하나(placeholder "더 알고 싶은 것"). Enter = `POST /api/branches` 후 판을 다시 그리고 새 카드 제목에 초점. Esc나 빈 칸 = 취소.
6. 접기 상태는 `localStorage['fold:'+sproutId]`(id 배열)에 둔다. 읽기·쓰기는 try/catch, 없으면 다 펼친다.
7. Tab 순서는 트리 깊이 우선 순서(DOM 순서)다.
8. 판의 스크롤 위치는 모듈 변수 `boardScroll[sproutId]`에 두고 판을 다시 그릴 때 되살린다. 카드를 닫고 돌아오면 그 카드 제목에 초점.

필기장
9. 열리면 textarea에 초점. "← 판으로"는 `<a href="#/sprout/:id">`. 떠날 때는 지금처럼 `route()`가 먼저 `save()`한다.
10. textarea 밖에서 Esc = 판으로. textarea 안에서 Esc = "판으로" 링크로 초점만 옮긴다 (키보드 갇힘 방지).
11. Tab / Shift+Tab = 커서가 있는 줄(여러 줄 선택이면 모두) 들여쓰기 / 내어쓰기. Enter = 윗줄의 들여쓰기와 `↳ `를 이어 쓴다. 규칙은 5-2의 `indentLines`, `carryIndent`.
12. 글을 바꿀 때는 `document.execCommand('insertText', false, text)`로 넣어 Ctrl+Z가 되게 한다. 실패하면 `setRangeText` 후 `area.oninput()`을 직접 부른다.
13. 띠지는 여러 개 펼칠 수 있다. 다시 그려도 펼친 것은 펼친 채 둔다 (지금 동작).
14. **임시 버튼:** "다 썼어요/이야기 들려줘", "막혔어요", "설명할게"는 `<div class="temp-actions">` 하나에만 둔다. 이 div와 그 안의 버튼 생성 코드 3줄을 지우면 사라지게 만들고, `teacher.open`, `student.open`, 썰 부르기 함수는 버튼 밖에서도 부를 수 있게 남긴다. 코드에 `// 임시: 쓰는 중 자동 질문이 생기면 지운다` 주석.

## 4. 시각 토큰 (`app/public/note.css`)

```css
:root {
  --desk: #e6f1e9; --dot: #c3d6c8;            /* 판 = 점 무늬 책상 */
  --paper: #fbf8f0; --paper-edge: #e4dcc8;     /* 종이 */
  --rule: #c7d5e4; --margin-line: #e0a39c;     /* 파란 줄, 빨간 여백 줄 (장식) */
  --ink: #1d3328; --ink-soft: #4a6353;         /* 종이 위 대비 12:1, 6.2:1 */
  --pencil: #8a6a4f;                           /* 연결선, 책상 위 4.2:1 */
  --accent: #1d6b4c;                           /* 버튼, 흰 글자 6.6:1 */
  --flag: #f2d16b; --memo: #f6d3ce;            /* 띠지, 메모지. 글자는 항상 --ink */
  --focus: 3px solid #1d6b4c;
  --hand: "Nanum Pen Script", "Gaegu", "Gowun Batang", "Batang", serif;
  --text: "Malgun Gothic", system-ui, sans-serif;
  --line: 32px;                                /* 노트 한 줄 높이 */
}
```

- 간격은 4, 8, 12, 16, 24, 32px만 쓴다. 본문 16px/1.7(지금 값), 노트 18px / `--line`, 손글씨 제목 28px(`--hand`, 설치된 글꼴이 없으면 바탕체로 떨어진다).
- 판: `.board { background: radial-gradient(var(--dot) 1px, transparent 1px) 0 0/24px 24px, var(--desk); overflow: auto; height: calc(100vh - 140px); position: relative; }` 안의 `.canvas`는 `position: relative`, 크기는 카드 끝 + 200px. 연결선 `<svg class="wires">`는 canvas 전체를 덮고 `pointer-events: none`, `stroke: var(--pencil); stroke-width: 2; fill: none`, 어긋난 가지 `stroke-dasharray: 2 9`(tree.js와 같음).
- 카드: `.card { position: absolute; width: 220px; min-height: 96px; background: var(--paper); border: 1px solid var(--paper-edge); border-radius: 4px; box-shadow: 0 1px 2px rgb(0 0 0 / .08), 0 4px 12px rgb(29 51 40 / .10); padding: 12px 16px; cursor: grab; touch-action: none; }` 제목은 `--hand` 22px. `.card.trunk`는 폭 260px, 제목 26px. `.card.astray`는 `border: 2px dashed var(--pencil)`. 미리보기는 `-webkit-line-clamp: 3`, `white-space: pre-wrap`, `--ink-soft` 14px. 끄는 중 `.dragging { cursor: grabbing; box-shadow: 0 8px 24px rgb(29 51 40 / .2); }`.
- 종이: `.paper { position: relative; background: var(--paper); border-radius: 4px; padding: 24px 32px 24px 72px; box-shadow: 0 1px 2px rgb(0 0 0 / .08), 0 8px 24px rgb(29 51 40 / .12); }` `.paper::before { content: ""; position: absolute; left: 56px; top: 0; bottom: 0; width: 2px; background: var(--margin-line); }` `.paper:focus-within { outline: var(--focus); outline-offset: 2px; }`
- 줄 노트: `.paper textarea { border: 0; border-radius: 0; padding: 0; width: 100%; min-height: calc(var(--line) * 14); font: 18px/var(--line) var(--text); color: var(--ink); background: transparent repeating-linear-gradient(transparent 0 calc(var(--line) - 1px), var(--rule) calc(var(--line) - 1px) var(--line)); background-attachment: local; outline: none; }` (초점 표시는 `.paper:focus-within`이 맡는다.)
- 띠지: `.flag-tale > summary { list-style: none; background: var(--flag); color: var(--ink); padding: 4px 12px 4px 16px; margin-right: -24px; clip-path: polygon(8px 0, 100% 0, 100% 100%, 8px 100%, 0 50%); }` 앞에 "?" 글자와 지금의 `.leaf` 잎 모양을 둔다. 펼친 몸통은 `background: #fffdf5; border-left: 4px solid var(--flag); padding: 12px;`.
- 메모지: `.flag-fix { background: var(--memo); transform: rotate(-1deg); padding: 12px; box-shadow: 0 2px 4px rgb(0 0 0 / .1); }` 머리 "✎ 미네르바의 메모".
- 모든 초점 가능한 요소: `:focus-visible { outline: var(--focus); outline-offset: 2px; }`. 색만으로 구별하지 않는다: 띠지 "?", 메모 "✎", 어긋난 가지 점선 + 글자, 잎은 모양.

## 5. 데이터와 API (최소)

### 5-1. 서버
- `db.mjs`의 `ADDED.branches`에 `x: 'REAL'`, `y: 'REAL'` 추가 (NULL = 자동 배치). 기존 백업 규칙이 그대로 적용된다. `GET /api/state`는 `SELECT *`라 바꿀 것 없음.
- `server.mjs`에 `'PUT /api/place': ({ id, x, y })`: `id`는 정수, `x`, `y`는 유한한 숫자가 아니면 400. 0~20000으로 자르고 반올림. 가지가 없으면 404. **`rev`는 건드리지 않는다** (노트 저장의 rev 충돌과 섞이지 않게). `{}` 반환.
- `files`에 `'/board.js': ['board.js', 'text/javascript']`, `'/note.css': ['note.css', 'text/css']` 추가.

### 5-2. `app/public/board.js` (DOM 없는 계산만, node 테스트 가능)
- `place(branches, folded = new Set())` → `Map(id → {x, y})`. 자동 좌표: 깊이 × 280 + 24, 잎 카드는 차례로 y = 24 + 순번 × 120, 부모는 첫·끝 자식 y의 가운데. 접힌 카드의 자손은 결과에 없다 (접힌 카드는 잎으로 센다). 실제 좌표: 저장된 `x, y`가 있으면 그것, 없으면 `실제(부모) + (자동(나) − 자동(부모))`. 줄기는 부모가 없으므로 자동 좌표.
- `indentLines(value, start, end, back)` → `{ from, to, text }` (바꿀 범위와 새 글). 들여쓰기: 줄 앞에 공백 2칸, 그 줄이 (공백 뒤) `↳ `나 `- `로 시작하지 않으면 `↳ `도 붙인다. 내어쓰기: 앞 공백 2칸을 빼고, 공백이 없으면 `↳ `를 뺀다.
- `carryIndent(line)` → Enter 뒤에 넣을 앞부분 (`"  ↳ "` 같은 줄 앞 공백 + `↳ `). 내용 없이 `↳ `만 있는 줄에서 Enter면 빈 문자열(목록 끝내기).
- `// shortcut: 자동 배치는 저장된 카드와 겹칠 수 있다. 겹침이 불편해지면 충돌 밀어내기를 더한다.`

## 6. 파일

| 파일 | 바꾸는 것 |
|---|---|
| `app/db.mjs` | `x`, `y` 열 추가 |
| `app/server.mjs` | `PUT /api/place`, `files` 두 줄 |
| `app/public/board.js` (새) | `place`, `indentLines`, `carryIndent` |
| `app/public/note.css` (새) | 4절의 판, 카드, 종이, 띠지, 메모 스타일. `index.html`의 `<head>`에서 `<link rel="stylesheet" href="/note.css">` |
| `app/public/index.html` | `sprout()`를 `sprout(sproutId, branchId)` 안의 `aside()`, `board()`, `notebook()` 세 부분으로 나눈다. `el`, `api`, `save`, `press`, `rootBox`, `taleView`, `home`, `notes`, `finish`, `route`는 그대로 쓴다 |
| `app/server.test.mjs` | 7절의 새 검사 |

`branchId`가 없으면 `editor = null`(판만). 수집 폴링은 `editor` 대신 `route()`의 `turn`을 잡아 두고 `turn`이 바뀌면 멈춘다 (판에서도 폴링해야 하므로).

## 7. 구현 순서 (단계마다 확인하고 다음으로)

1. **자리 저장 API.** `x`, `y` 열, `PUT /api/place`. 확인: `node --test app/server.test.mjs`에 새 검사 — 자리를 저장하면 다시 켜도 남고, 그 뒤 예전 `rev`로 `PUT /api/note`가 200, 숫자가 아니면 400, 없는 가지 404. 1단계 DB 이어 쓰기 검사도 통과.
2. **`board.js`.** 확인: 새 검사 — 자식이 부모 오른쪽에 있다, 저장한 자리를 쓴다, 자리 없는 자식이 옮긴 부모를 따라간다, 접힌 카드의 자손은 빠진다, `indentLines` 들여쓰기·내어쓰기·여러 줄, `carryIndent`.
3. **판 보기.** `files`, `note.css` 연결, `main.wide`, aside(제목·이름 권하기·정원 옮기기는 머리줄, 나무·수집 상태·뿌리·토큰은 aside), 카드와 연결선(끌기 없이). 확인: 앱을 열어 새싹을 누르면 판이 나오고, 카드 제목을 누르면 `#/sprout/s/b`로 바뀐다. 수집 중이면 5초마다 상태가 바뀐다.
4. **필기장 옮기기 (모양은 그대로).** 지금 `sprout()`의 편집 부분을 `notebook()`으로 옮긴다. 확인: 8절 점검표를 손으로 모두 해 본다.
5. **종이 모양과 띠지.** `.paper`, 줄 노트, 손글씨 제목, margin 칸, `taleView`의 `details`에 `flag flag-tale`, 바로잡기를 `flag-fix` 메모로. 확인: 긴 글을 써서 스크롤해도 글자가 줄 위에 앉는다. 브라우저 200% 확대에서도 겹치지 않는다.
6. **들여쓰기와 Esc.** 3절 10~12. 확인: Tab, Shift+Tab, Enter, Ctrl+Z, Esc 두 번으로 판에 돌아가기를 키보드만으로.
7. **끌어 옮기기.** pointer 이벤트(`setPointerCapture`), 4px 규칙, `Alt+화살표`. 확인: 옮기고 새로고침해도 자리 유지, 노트 자동 저장이 409를 내지 않는다.
8. **`+`와 접기.** 3절 5~6. 확인: 마우스 없이 새 가지 만들기, 접기 상태가 새로고침 뒤에도 유지, 사생활 창(저장소 막힘)에서도 판이 뜬다.
9. **마무리 점검.** 키보드만으로 판 → 카드 → 썰 펼치기 → 판. 대비는 4절 값을 쓰는지 확인. `node --test app/server.test.mjs` 전체 통과.

## 8. 지켜야 할 기존 동작 (4단계와 9단계에서 하나씩 확인)

- [ ] 노트 자동 저장(입력 뒤 800ms), "쓰는 중…/저장됨/저장 안 됨" 표시
- [ ] rev 충돌(409) 때 덮어쓰지 않고, 같은 rev의 임시 보관 글은 자동 복원·저장, 다른 rev면 "저장되지 않았던 글" 안내
- [ ] 화면을 옮길 때와 창을 닫을 때(`pagehide`, keepalive) 저장, AI 부르기 전 저장 확인
- [ ] 썰: "다 썼어요/이야기 들려줘" 글자 바뀜, 그래서요?(open), 너무 멀어요(closer), 가지·새싹으로 키우기(grow, 이동), 지우기(remove), 잎 모양과 출처 펼치기, 펼친 썰 유지
- [ ] 바로잡기 표시
- [ ] 미네르바, 호문쿨루스 대화(대화가 있으면 패널이 열린 채), "어긋난 가지로 남기기"
- [ ] 어긋난 가지: 판에서 점선 + 글자, 나무에서 점선, "이해했어요, 나무에 합치기"
- [ ] 이름 권하기 받기/그대로, 처음 질문 표시
- [ ] 정원 옮기기
- [ ] 수집 상태 문구, "다시 살펴보기", 수집 중 5초 폴링
- [ ] 뿌리 목록: 조각마다 자동 저장과 임시 보관, 쓰는 중 다시 그려지지 않음, 마무리하기
- [ ] 나무 그림: 노트를 저장하면 aside의 나무가 바로 자란다
- [ ] 토큰 수 표시
- [ ] "뻗기" 새 가지 폼, 처음·내 노트·마치기 화면과 그 링크(`#/sprout/s/b`가 카드를 연다)
- [ ] 아카식 기록(`records`)은 화면에 나가지 않는다. 사용자·AI 글은 `textContent`로만

## 9. 사진과 그림 (이번에 안 함, 다음 차례의 설계)

손그림처럼 노트에 사진과 그림을 붙이는 것은 **다음 차례**로 미룬다. 이번 차례는 판과 필기장의 느낌에 집중한다. 다음 차례 설계:
- 표 `pictures (id, branch_id, mime, data BLOB, caption)`. `POST /api/picture {branchId, dataUrl, caption}`: 브라우저가 canvas로 긴 변 1280px JPEG로 줄여 보낸다(`readJson`의 1MB 한도 안). `GET /api/picture/:id`는 `nosniff`와 이미지 형식으로 보낸다.
- 붙이기: Ctrl+V, 끌어 놓기, "사진 붙이기" 버튼. 그림은 간단한 펜·지우개 canvas를 PNG로 같은 곳에 저장.
- 보이기: 줄 노트 아래에 테이프 붙인 사진처럼(`::before`로 반투명 테이프), 설명(caption)은 `alt`로도 쓴다. 저장하면 잔디를 칠한다.

## 10. 이번에 하지 않는 것

- 사진, 그림 (9절)
- 판 확대·축소, 카드 묶음(섹션), 부모-자식이 아닌 카드끼리 화살표, 여러 카드 한꺼번에 옮기기
- 꼬리표를 특정 문장 옆에 붙이기 (AI가 문장 위치를 돌려줘야 함)
- 쓰는 중 자동 질문, 자동 AI 호출
- 가지 지우기, 이름 바꾸기, 굵게·제목 같은 서식, 검색
- 손글씨 글꼴 파일 넣기 (설치돼 있으면 쓰고, 없으면 바탕체)
- 다크 모드, 휴대폰 화면, 애니메이션
