# v4 시안을 앱으로 옮기기: 구현 계획

구현자(Sonnet)는 이 문서만 보고 단계별로 만든다. 한 단계를 끝내고 테스트와 캡처를 통과해야 다음 단계로 간다.
근거: [의도: 정원 다시 설계](../intent/garden-redesign.md)의 "v4 시안 확정"(가장 우선), [의도](../intent/knowledge-garden.md), [스펙 0절](../specs/knowledge-garden.md), [v4](v4.md)와 [v4 파일](v4/), [mockup-v2](mockup-v2.md), [노트 화면](note-screen.md), [리뷰](review-2026-11-27.md).
우선순위: 사용자 의도 > 이 문서 > v4 > v2 > note-screen. 이 문서에 없는 화면 모양은 v4 파일을 그대로 따른다.

## 0. 지킬 것

- npm, 빌드 없음. 브라우저는 지금처럼 `<script type="module">` + 서버가 주는 파일. 새 파일은 모두 `server.mjs`의 `files`에 적는다.
- 서버는 127.0.0.1:4173, Host 검사와 JSON 검사(`readJson`)를 그대로 둔다. 새 경로도 모두 그 안을 지난다.
- AI는 `app/ai.mjs`의 `run()`으로만 (`claude -p`, 키 없음, 도구 없음). 새 AI 호출은 2단계의 이름 짓기 하나뿐이다.
- 사용자·AI·웹 글은 `textContent`(지금의 `el()`)나 속성값으로만 넣는다. `innerHTML`은 `art.js`·`paper-root.js`가 만든 **그림 문자열**에만 쓰며, 이 문자열에는 사용자 글이 들어가지 않는다 (테스트로 확인, 1-6).
- **`app/data/`는 열지도 복사하지도 않는다.** 모든 확인은 임시 DB(`GARDEN_DB`)와 가짜 AI로 한다. 실제 노트로 보는 것은 사용자가 한다 (8절).
- DB는 열과 표를 **더하기만** 한다. 더할 것이 있으면 지금처럼 먼저 `.backup`을 만든다 (1-2에서 새 표도 백업 조건에 넣는다).
- [note-screen.md 8절](note-screen.md) 점검표의 동작은 모두 남긴다. 단계마다 손으로 한 번씩 확인한다.
- 앱에 견본 지식이나 견본 글을 넣지 않는다. v4의 `data.js`, 시안 조절(`.mock-ctl`), `?check`는 옮기지 않는다 (`?check`의 확인은 node 테스트로 옮긴다).
- 되돌리기: 바뀌기 전의 앱은 `backup/2026-11-27-before-v4/`에 있다.

## 1. 시안이 지어낸 데이터와 실제 설계

| 시안에 보이는 것 | 앱에 이미 있는 것 | 최소 설계 | AI 토큰 |
|---|---|---|---|
| 조각마다 내 한 줄 (`mine`) | `root_notes.note` (조각마다 쓰는 내 말, 지금 aside의 뿌리 글칸) | 그 글의 **첫 줄**을 보인다 (`firstLine`). 쓰는 곳은 왼쪽 칸 발췌의 각 조각을 펼치면 나오는 지금의 글칸 | 0 |
| 조각의 짧은 이름 (`중력`, `깃털 실험`) | 없음 (`claim`은 문장) | `records.name` 열. 새 수집은 판정(JUDGE) 답에 `name`을 함께 받는다. 예전 조각은 뿌리 화면을 처음 열 때 한 번 이름을 짓는다 (2단계) | 수집마다 출력 +약 100. 예전 조각은 한 번만 약 1천~1.5천 |
| 구역 (물리학, 화학 …) | 없음 (정원 이름만, 자유 글자) | 고정 목록 `kinds.js` + `sprouts.zone` 열. 1단계는 손으로 고르고, 3단계부터 심을 때 AI가 목록에서 고른다. 없으면 "그 밖" | 심을 때마다 입력 +약 250 (Haiku) |
| 줄 옆 꼬리표 | 없음 (썰만 있음, 여백에 쌓임) | "다 썼어요" 호출 하나에 `tags` 0~2개를 함께 받는다: `{line, question}`, `line`은 노트의 한 줄을 그대로 옮긴 것. `tales` 표의 행으로 저장하고 `anchor` 열에 그 줄을 둔다. 화면이 그 줄을 찾아 옆에 단다 | 썰 호출마다 입력 +약 80, 출력 +약 80 (Sonnet) |
| 사진과 그림 | 없음 | [note-screen.md 9절](note-screen.md) 그대로: `pictures` 표, 올리기·보기·지우기 | 0 (AI에 보내지 않음) |
| 갓 그은 선 (가장 최근 조각) | 없음 (시간 기록 없음) | `root_notes.at` 열: 내 말을 저장한 때. 가장 최근에 내 말로 적은 조각이 "갓 그은 선". 아무도 없으면 조각 중 가장 큰 기록 번호 | 0 |
| 정원 풍경 8가지 | 없음 | 코드로 그린다. 과학·역사만 v4대로, 나머지는 기본 풀밭 | 0 |
| 고대·중세 조각 | `when()`은 1000~2099년과 세기만 읽음 | `when()`이 "기원전 N년"과 세 자리 연도도 읽게 한다 (2단계). 연도를 못 읽은 조각은 뿌리 그림에 그리지 않고 왼쪽 칸 발췌 끝에 "시기 미상"으로만 남긴다 (지금과 같음) | 0 |

새로 부르는 AI는 2단계의 `ai.rootNames` 하나다. 나머지는 이미 하는 호출에 칸을 더한다. 썰 프롬프트는 꼬리표 지시를 **맨 끝에 짧게** 붙여 이야기 지시가 흐려지지 않게 한다.

## 2. 공통 틀 (1단계에서 만든다)

### 2-1. 모듈

- v4의 `art.js`, `paper-root.js`는 즉시실행 함수 + `window.*`다. 앱에서는 감싼 함수를 벗기고 `export { … }`로 바꾼 **ES 모듈**로 둔다 (DOM을 쓰지 않으므로 node 테스트에서 그대로 import된다). `paper-root.js`는 `import { hash, rng, smooth, ribbon } from './art.js'`.
- 새 `app/public/kinds.js` (DOM 없음, 서버도 `./public/kinds.js`로 import):

```js
// 정원(대주제)과 구역의 고정 목록. 스펙 0절 표. q = 섬의 사분면(art.js QUAD와 같은 뜻), null = 아무 곳.
export const KINDS = [
  { name: '과학', scene: 'science', etc: 'oak', zones: [['생명과학', 'willow', 0], ['물리학', 'cherry', 1], ['지구과학', 'ginkgo', 2], ['화학', 'maple', 3]] },
  { name: '수학', scene: 'meadow', etc: 'oak', zones: [['수와 식', 'birch', 0], ['도형과 공간', 'beech', 1], ['변화', 'cherry', 2], ['확률과 통계', 'ginkgo', 3], ['논리', 'olive', null]] },
  { name: '역사', scene: 'history', etc: 'willow', zones: [['고대', 'olive', 0], ['중세', 'oak', 1], ['근대', 'beech', 2], ['현대', 'birch', 3]] },
  { name: '사회', scene: 'meadow', etc: 'oak', zones: [['경제', 'ginkgo', 0], ['정치와 법', 'beech', 1], ['심리', 'willow', 2], ['사회와 문화', 'cherry', 3]] },
  { name: '철학', scene: 'meadow', etc: 'oak', zones: [['존재와 인식', 'olive', 0], ['윤리', 'willow', 1], ['사상', 'beech', 2]] },
  { name: '예술', scene: 'meadow', etc: 'oak', zones: [['미술', 'cherry', 0], ['음악', 'birch', 1], ['문학', 'maple', 2], ['건축과 영상', 'ginkgo', 3]] },
  { name: '기술', scene: 'meadow', etc: 'oak', zones: [['컴퓨터', 'birch', 0], ['기계와 에너지', 'maple', 1], ['생활 기술', 'ginkgo', 2]] },
  { name: '그 밖', scene: 'meadow', etc: 'oak', zones: [] },
];
```
  - `kindOf(gardenName)`: 이름이 같은 것, 없으면 "그 밖". **예전 정원(목록에 없는 이름)은 이렇게 "그 밖"의 기본 풀밭으로 보일 뿐, 이름도 데이터도 바뀌지 않는다.**
  - `zonesOf(gardenName)`: `[{ name, species, q }]` + 맨 끝 `{ name: '그 밖', species: kind.etc, q: null }`.
  - `zoneOf(gardenName, zone)`: 목록에 있으면 그 구역, 없거나 `null`이면 "그 밖".
  - `nodesOf(branches)`: 한 새싹의 가지 → `growTree`의 nodes. 줄기(부모 없음)는 나무 자체이므로 빼고 그 자식부터. 마디 `{ title: b.name, path: 조상 id들을 '/'로 이은 것 (예 '12/15'), bent: b.kind === '어긋난', empty: !b.note.trim(), hidden: false, children }`. **씨앗은 id로만** 만든다: 이름을 바꿔도 나무 모양이 그대로다.
  - `treeKey(sprout) = 's' + sprout.id` (`growTree`의 `title`, `drawScene`의 나무 `title`). 이름은 그림 문자열에 들어가지 않는다.
  - `LEAF_CLASS = { fresh: '', yellow: 'faded', withered: 'withered', new: 'curled' }` (v4 CSS의 잎 모양). 뜻 글자는 지금의 `LEAF`.
  - `firstLine(note) = note.trim().split('\n')[0]`.

### 2-2. 화면 틀과 CSS

- `index.html`의 `<body>`: `<a class="skip" href="#main">본문으로 건너뛰기</a><header></header><div id="app"></div>`. 해시 경로를 쓰므로 건너뛰기는 `click`에서 `preventDefault()` 후 `#main`에 `focus()`.
- 화면마다 머리줄을 다시 만든다 (`head(kind, crumbs)` 하나). 판: v4 `board.html`의 `.top` (Silva, 위치 `정원 › 구역 › 새싹`, 오른쪽 `내 노트` `마치기` 링크). 필기장: `.top` (Silva, 내 노트, 마치기). 뿌리·숲: v4 `.bar` (2·3단계). 내 노트·마치기·옛 처음 화면: 지금 머리줄.
- CSS는 화면마다 하나만 켠다. `<style id="plain">`(지금 인라인 스타일 그대로), `<link id="css-silva" href="/silva.css">`, 2단계 `/roots.css`, 3단계 `/forest.css`. `route()`가 해당 것만 `disabled = false`. 서로 같은 이름(`.tip`, `.leaf`, `.bar`)이 있어도 동시에 켜지지 않으므로 고칠 필요가 없다. `body.className`은 `board-page` / `note-page` / `roots-page` / `forest-page` / ``.
- `app/public/silva.css` = v4 `silva.css`에서 v2 정원 규칙(`.garden-page`부터 `.days span`까지, `.tabs`)과 `.mock-ctl`을 뺀 것 + 지금 `note.css`에만 있는 앱 규칙(끌기 `.dragging`, 카드 안 입력칸, `touch-action`, `user-select`, 대화 `.chat`)을 v4 토큰으로 옮긴 것. `note.css`는 지운다.
- 버튼은 모두 `.btn`, 주 버튼은 `.btn.primary`. `button()` 도우미가 `btn`을 늘 붙인다.

## 3. 1단계: 카드 판, 필기장, 새 나무

### 3-1. 파일

| 파일 | 바꾸는 것 |
|---|---|
| `app/public/art.js` (새) | v4 `art.js`를 ES 모듈로 + `PRESETS.meadow`. 그림은 바꾸지 않는다 (`drawScene` 손질은 3단계) |
| `app/public/kinds.js` (새) | 2-1 |
| `app/public/silva.css` (새), `note.css` (지움) | 2-2, 3-3의 앱 규칙 |
| `app/public/index.html` | 2-2 틀, `sprout()`의 판·필기장·왼쪽 칸 DOM을 v4 모양으로, 꼬리표, 사진·그림, 리뷰 1·2 |
| `app/db.mjs` | `tales.anchor TEXT`, `sprouts.zone TEXT`, 표 `pictures`, 새 표도 백업 조건에 |
| `app/server.mjs` | `files`, 꼬리표 저장, 사진 경로 셋, `PUT /api/garden`의 `zone` |
| `app/ai.mjs` | `TALES`에 `tags`, `parseTales`가 `tags`를 거름 |
| `app/server.test.mjs` | 3-5 |

`tree.js`는 옛 처음 화면과 마치기 화면이 아직 쓰므로 3단계까지 남긴다.

### 3-2. 서버, API, 스키마

**스키마 (`db.mjs`)**
- `ADDED.tales.anchor: 'TEXT'` (꼬리표가 붙은 노트 줄, 썰은 NULL), `ADDED.sprouts.zone: 'TEXT'` (NULL = 그 밖).
- `CREATE TABLE IF NOT EXISTS pictures (id INTEGER PRIMARY KEY, branch_id INTEGER NOT NULL REFERENCES branches, kind TEXT NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL, caption TEXT NOT NULL DEFAULT '')`.
- 백업: `CREATE` 전에 `sqlite_master`로 있던 표를 읽어 둔다. 새싹이 있는 예전 파일에서 **빠진 열이나 빠진 표**가 하나라도 있으면 `CREATE`·`ALTER`보다 먼저 `.backup`을 만든다 (이전 백업은 덮어쓰지 않는다, 지금 규칙).

**꼬리표 (`ai.mjs`, `server.mjs`)**
- `TALES` 끝에 한 줄: `tags: 노트의 한 줄에서 한 걸음만 더 나아간 짧은 질문 0~2개. line은 그 줄을 노트에서 글자 그대로 옮긴다. 노트가 비었으면 []. JSON에 "tags":[{"line":"","question":""}]를 더한다.` (예시 JSON에도 `tags`를 넣는다.)
- `parseTales`: `tags`는 배열이 아니면 `[]`, 앞 2개, `line` ≤ 200자, `question` ≤ 200자, 둘 다 있는 것만.
- `POST /api/tales`의 저장 트랜잭션: `branch.note.split('\n').some(l => l.trim() === tag.line.trim())`인 꼬리표만 `tales` 행으로 넣는다: `title = question = 질문, hook = more = closer = '', dest = 'branch', garden = '', leaf = NULL, sources = '[]', record_ids = '[]', anchor = line`. 기존 "새 호출이면 안 본 썰을 removed로" 규칙이 꼬리표에도 그대로 적용된다. `/api/tale`의 grow, remove는 바꿀 것이 없다 (꼬리표는 기록이 없어 뿌리에 영향 없음).

**사진과 그림**
- `POST /api/picture {branchId, kind, dataUrl, caption}`: `findBranch` (없으면 404). `kind`는 `'photo'|'drawing'`. `dataUrl`은 `/^data:(image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+=*)$/`, 풀어 낸 바이트가 첫 바이트 `FF D8 FF`(jpeg) 또는 `89 50 4E 47`(png)과 맞고 720,000바이트 이하. 어긋나면 400 "사진을 읽지 못했어요". `caption`은 문자열이면 다듬어 200자까지, 아니면 ''. 넣고 가꾼 날을 칠한다 (`tended_days`). `{ id }`.
- `GET /api/picture?id=N`: `createServer`에서 라우트보다 먼저 처리. 정수가 아니거나 없으면 404 JSON. 있으면 `mime` 그대로(저장된 두 값만 가능), `x-content-type-options: nosniff`. `send()`는 `image/`로 시작하면 `charset`을 붙이지 않게 고친다.
- `DELETE /api/picture {id}`: 정수 아니면 400, 없으면 404, 지우고 `{}`.
- `GET /api/state`에 `pictures: SELECT id, branch_id, kind, caption FROM pictures ORDER BY id` (`data`는 내보내지 않는다).

**구역 손으로 옮기기**: `PUT /api/garden {sproutId, garden, zone}`. `zone`은 `zonesOf(garden)`에 있고 "그 밖"이 아니면 저장, 아니면 NULL. 나머지는 지금 그대로 (빈 정원 지우기 포함).

### 3-3. 화면 (`index.html`)

모양은 v4 `board.html`, `notebook.html`과 같게. 바뀌는 것은 DOM의 class와 자리이며, 동작 코드(`save`, `press`, `place`, 끌기, 접기, `+`, 들여쓰기, Esc, 폴링, 임시 보관)는 그대로 쓴다.

**판 (`#/sprout/:id`)**: `body.board-page`, `<div class="split">` 안에 `<main id="main" class="board" tabindex="-1" aria-label="카드 판">`과 `<aside aria-label="나무와 뿌리">`.
- 카드: `li.card` (캔버스는 `ul.canvas`, 연결선 SVG는 첫 `li aria-hidden`의 `svg.links`, 어긋난 가지 선은 `.off`). 제목은 `h2 > a` (지금 링크). 줄기 `.trunk` (띠 색은 `style.setProperty('--c-mid', SPECIES[species].mid)`), 노트가 빈 카드 `.empty` + `<p>아직 적지 않았어요</p>`, 어긋난 가지 `.stray` + `.stray-label`, 썰·꼬리표가 있으면 `.flag` + 숨은 글자 "썰 있음". `+`는 `.btn.add`, 접기 `.btn.fold` (`aria-label` "아래 가지 N개 접기/펴기").
- 왼쪽 칸 순서: `h1.aside-title`(새싹 이름) → `.meta` "처음 질문: …"(이름이 바뀐 때만) → 나무(아래) → 풀 둔덕 → 뿌리 발췌(아래) → 범례 → `section.suggest`(이름 권하기, 있을 때만) → `.meta` 수집 상태 + "다시 살펴보기" → `.meta` 토큰 수 → 정원·구역 옮기기 폼 (`정원 [입력+datalist] 구역 [select] [옮기기]`, 구역 select는 입력한 정원의 `zonesOf`로 다시 채운다).
- **나무**: v4 `side.js`의 `drawTree`를 옮긴다. `growTree({ title: treeKey(s), species: zoneOf(garden, s.zone).species, nodes: nodesOf(branches), garden: kindOf(garden).scene, ...PRESETS[scene]의 light·rim·stone })`, `getBBox`로 viewBox 맞춤, 둔덕은 `PRESETS[scene]`의 풀색. `PRESETS.meadow`(= `science` 값 복사)는 이 단계에서 `art.js`에 더한다. `aria-label` = "‹이름› 나무" (숫자 없음). 노트를 저장하면 바로 다시 그린다 (지금 `drawNow`).
- **뿌리 발췌** (`section.ground`, v4 7-2, 이 단계는 "에서 이어짐"과 "뿌리에서 이 갈래 보기" 링크 없이): `rootsOf(sproutId)` 순서대로 `li` (내 말이 있으면 `.mine`). 줄 = `.when`(조각 `label` + 잎 `span.leaf.{LEAF_CLASS}` `role="img"` `aria-label={LEAF}`) + `<details>`: `summary`의 `.title` = `firstLine(note)` 또는 `told(piece)`, 숨은 글자 ", 내 말로 적음"/", 아직". 펼치면 지금의 `rootBox` 내용(글칸, 저장 상태, "이어 놓은 조각이에요"(explored가 아닐 때), 잎 뜻과 출처). `rootBox`는 `li`가 아니라 이 내용을 돌려주게 나누고, 저장되면 `.title` 글자와 `.mine`만 고친다 (쓰는 중 다시 그리지 않는 규칙 유지). 조각이 없으면 지금 문장 하나(“그래서요?”는 곧은따옴표를 `“ ”`로). 끝에 술(장식 SVG), 그 아래 "마무리하기" 버튼(지금 조건).

**필기장 (`#/sprout/:id/:branchId`)**: `body.note-page`, `<div class="note-grid">` = `nav.crumbs`(첫 링크 "카드 판" = `#/sprout/:id`, 그다음 가지 경로, "띠지로 가기" `.text-btn`은 남긴다) + `.margin` + `<main id="main" class="paper">` + `aside` + `.under`(grid-column 3, row 3: 저장 안 된 글 안내, 합치기, 오류 줄, 미네르바·호문쿨루스 대화, 새 가지 폼).
- 종이: `h1`(가지 이름) → textarea(지금 것, 17px/32px, 배경 없음, 테두리 없음: 줄은 `.paper` 배경이 긋는다) → `.sketches` → `.foot`(저장 상태 `role="status"`, `<kbd>Tab</kbd> 들여쓰기 <kbd>Esc</kbd> 판으로`, `.temp-actions` 세 버튼(지금 코드와 주석 그대로), "사진 붙이기" "그리기"). textarea는 **내용만큼 자란다** (`input` 때 `style.height = scrollHeight`): 안쪽 스크롤이 없어야 꼬리표 자리가 맞는다.
- 썰: `taleView`를 `details.ribbon`으로 (`summary` = `span.leaf` `role="img"` `aria-label` + `.title` + 다른 정원이면 `.other`. 몸통 `.body`: hook, "그래서요?", more + `.question`, `.actions`, 잎 뜻과 출처 `details.source`). `anchor`가 없는 것만 여백에. 바로잡기는 `section.memo` "✎ 미네르바의 메모".
- 꼬리표: `anchor`가 있는 것. 종이 안 `div.tails`(종이 오른쪽 밖, `position: absolute; left: calc(100% + 32px)`)에 `details.tail`(요약 "? 질문", 몸통 = 질문 + "가지로 키우기" "지우기"). 자리: 숨은 거울 `div`(textarea와 같은 폭·글꼴·`white-space: pre-wrap`)에 `value`의 그 줄 시작까지 넣고 끝에 `span`을 달아 `offsetTop`을 잰다 → `top = textarea.offsetTop + 그 값`. 줄을 찾지 못하면(고쳐 썼으면) 꼬리표 묶음 맨 아래에 쌓는다. 입력(800ms 저장과 함께)과 창 크기 바뀔 때 다시 잰다. 1280px보다 좁으면 `.tails`는 종이 바로 아래 목록. 점선 `.lead`는 꼬리표 왼쪽 16px 짧은 선으로만 (글 끝까지 잇지 않는다).
- 왼쪽 칸: 판과 같은 것 + 나무에 `mark` = 지금 가지의 `path` (줄기면 없음) + 숨은 글자 "지금 쓰는 가지: …". 이름 권하기·수집·토큰·옮기기 폼은 판에만 둔다 (v4 필기장 왼쪽 칸에 없음).
- Esc 전역 처리는 `.note-grid .crumbs a`를 찾게 고친다 (판 머리줄의 위치 링크와 헷갈리지 않게).

**사진과 그림 (note-screen 9절)**
- 붙이기: "사진 붙이기"(숨은 `input type=file accept="image/*"`), 글칸에서 Ctrl+V(클립보드에 그림 파일이 있을 때만 `preventDefault`), 종이에 끌어 놓기. 브라우저가 `createImageBitmap` → canvas로 긴 변 1280px 이하 → `toDataURL('image/jpeg', q)`를 q = .85, .7, .55로 줄여 950,000자 이하가 되는 첫 값. 안 되면 "사진이 너무 커요".
- 그리기: "그리기"를 누르면 `.sketches` 자리에 canvas 640×384(CSS 폭 100%) + "펜" "지우개"(`globalCompositeOperation = 'destination-out'`, 16px) + "붙이기" "그만두기". 펜 2px `--graphite`, 둥근 끝, pointer 이벤트. 붙이면 투명 PNG.
- 붙이기 전 미리보기 한 칸 + 설명 입력(placeholder "설명 (그림을 못 보는 사람에게도 읽혀요)") + "붙이기"(`press`) + "그만두기". 붙인 뒤 설명은 고치지 않는다 (지우고 다시 붙인다).
- 보이기: `figure` > `div.art.photo|drawing` > `img src="/api/picture?id=N" alt={caption}` (`object-fit: cover`/`contain`) + `figcaption`(caption) + 작은 "지우기"(`confirm('이 사진을 지울까요?')` 뒤 `DELETE`). 이 가지의 것만, 오래된 순.

**리뷰 1·2**
- 1: "이 이름으로", "그대로 둘래요", "아카식 레코드에게 살펴보게 하기/다시 살펴보기", "‹말›을 어긋난 가지로 남기기"를 모두 `press(event.currentTarget, error, '…', work)`로. 같은 손질로 "마무리하기", "나무에 합치기"(리뷰 11)도 `press`로 감싼다.
- 2: 썰 "지우기"와 꼬리표 "지우기"는 `confirm('이 썰을 지울까요?')`/`'이 질문을 지울까요?'`가 참일 때만 보낸다.
- "‹말›을" 조사: `/[가-힣]$/`의 받침으로 을/를 (리뷰 8, 한 줄).

### 3-4. 빈 상태

- 줄기만 있는 새싹: 나무는 `growTree`의 떡잎(N=0), 판은 줄기 카드 하나, 발췌는 지금 문장 하나. 사진 없으면 `.sketches`는 그리지 않는다. 꼬리표·썰이 없으면 여백과 꼬리표 칸은 비어 있되 자리는 그대로 (안내문 없음).

### 3-5. 테스트 (`node --test app/server.test.mjs`, 임시 DB와 가짜 AI)

가짜 AI의 `tales`는 `tags: [{ line: '지구가', question: '지구도 움직일까?' }, { line: '없는 줄', question: 'x' }]`를 더 돌려준다.
1. 기존 검사 모두 통과 (`layout` 검사는 3단계까지 남긴다).
2. 꼬리표: 노트 "지구가\n끌어당긴다" 저장 후 "다 썼어요" → `state.tales` 중 `anchor`가 있는 것은 `'지구가'` 하나. grow하면 그 질문 이름의 가지가 생기고, remove하면 사라진다. 뿌리(`roots`)는 그대로 `[]`.
3. `parseTales`: `tags`가 없거나 깨져도 썰은 읽힌다, 3개 넘으면 2개.
4. 사진: 1×1 PNG 상수로 올리기 → `id`. `GET /api/picture?id=`가 같은 바이트, `content-type: image/png`, `nosniff`. `state.pictures`에 `data` 없음. 가꾼 날이 칠해짐. 400: `data:text/html`, PNG라 하고 JPEG 바이트, 720,000바이트 초과, `kind: 'x'`. 404: 없는 가지, 없는 사진. 지우면 다시 GET 404.
5. 백업: 지금 스키마로 만든 DB에서 `pictures` 표만 지운(`DROP TABLE`) 파일을 다시 열면 `.backup`이 생기고 표가 다시 있고 노트가 그대로다. `tales.anchor`를 `ALTER TABLE … DROP COLUMN`한 파일도 같다.
6. 구역: `PUT /api/garden {zone: '물리학'}`(과학) 저장, `{zone: '고대'}`(과학) → NULL, `{zone: '그 밖'}` → NULL.
7. 그림 (`art.js`, `kinds.js`): `nodesOf`가 줄기를 빼고 자식을 잇고 `bent`/`empty`/`path`가 맞다. 같은 입력으로 두 번 그린 `growTree` 문자열이 같다. 가지 이름과 새싹 이름을 바꿔도 문자열이 같다. 이름이 `<img src=x onerror=alert(1)>`인 가지가 있어도 문자열에 `<img`가 없다. 노트를 쓰면(빈 칸 → 글) 문자열이 바뀐다. `mark`를 주면 `stroke="var(--ink)"` 윤곽이 더해지고, 주지 않으면 결과가 그 전과 같다.

### 3-6. 캡처 확인 (agent-browser, 1366×768과 1920×1080)

임시 DB: scratch 폴더의 일회용 스크립트가 `createApp(임시파일, 가짜 AI)`로 4174번에 띄우고 API로 채운다 (줄기 + 가지 6~7개, 노트 몇 개, 어긋난 가지 하나, 썰 둘, 꼬리표 둘, 사진 하나, 그림 하나, 뿌리 조각 셋). 스크립트와 DB는 `app/` 밖에 두고 커밋하지 않는다. 빈 DB로도 한 번.
1. 판을 v4 `board.html`과 나란히: 머리줄, 책상 결, 카드 모양(줄기 띠, 빈 카드, 기운 어긋난 가지, 띠지), 연결선, 왼쪽 칸 순서가 같다. 다른 것은 글 내용뿐.
2. 필기장을 v4 `notebook.html`과 나란히: 여백의 띠지·메모, 줄 위에 앉은 글자, 꼬리표가 그 줄 높이, 사진(테이프)과 그림, 바닥 줄. 긴 글로 스크롤해도 글자가 줄 위에, 꼬리표가 그 줄 옆.
3. 왼쪽 칸 나무가 숲 나무 문법(겹친 잎 덩어리, 갈색 줄기, 그림자)이고, 노트를 저장하면 그 자리에서 봉오리가 잎이 된다. 필기장에서는 지금 가지에 잉크 윤곽.
4. 200% 확대와 1100px 미만: 한 열, 가로 스크롤 없음, 꼬리표가 종이 아래.
5. 키보드만: 건너뛰기 → 카드 → 필기장 → Tab 들여쓰기 → Esc 두 번 판 → 띠지 펼치기 → 꼬리표 펼치기. 초점이 늘 보인다.
6. 빈 DB의 새싹 하나: 떡잎, 카드 하나, 문장 하나, 콘솔 오류 0.
7. AI를 끈 상태(가짜 `broken`)에서 이름 받기·다시 살펴보기·어긋난 가지 남기기가 오류 줄에 이유를 보이고 버튼이 다시 풀린다. 썰 지우기는 확인 창에서 취소하면 남는다.
8. note-screen.md 8절 점검표를 손으로 모두.

## 4. 2단계: 뿌리 화면과 겹친 이름 묶기

### 4-1. 파일

| 파일 | 바꾸는 것 |
|---|---|
| `app/public/paper-root.js` (새) | v4 것을 ES 모듈로. `lanes`를 `opts.lanes`로 받는다 (전역 `DATA` 없음). `crowd(nodes, u)` 추가 |
| `app/public/roots.js` (새), `roots.css` (새) | v4 `roots.js`·`roots.css`를 앱 화면 함수로. 시안 조절 없음 |
| `app/roots.mjs` | `when()` 확장, `pieces()`가 `name`, `at`, `branch_id`를 낸다 |
| `app/db.mjs` | `records.name TEXT`, `root_notes.at TEXT`, 표 `root_groups (key TEXT PRIMARY KEY, name TEXT NOT NULL)` |
| `app/akashic.mjs` | `JUDGE`가 `name`도 돌려준다 |
| `app/ai.mjs` | `ai.rootNames` |
| `app/server.mjs` | `POST /api/root-names`, `PUT /api/root`이 `at`을 씀, 같은 주제 가져오기가 `name`도 복사, `state.rootNames` |
| `app/public/index.html` | `#/roots`, `#/roots/:pieceId`, 발췌에 "에서 이어짐"과 링크, 판·필기장 머리줄에 `숲 뿌리` 링크는 넣지 않는다(v4 그대로) |

### 4-2. 서버, API, 스키마

- `when()`: 먼저 `/기원전\s*(\d{1,4})\s*년/` → `{ year: -N, label: '기원전 N년' }`, 다음 지금 규칙, 그다음 `/(?<!\d)(\d{3})\s*년/` → `{ year: N, label: 'N년' }`. 정렬과 시대만 바뀌고 데이터는 그대로다.
- `pieces()`: 각 조각에 `name: r.name || null`, `at: 노트의 at || null`, `branch_id` = 그 기록을 펼친 첫 썰의 `branch_id`(`seen`에 이미 있음), 없으면 그 새싹의 줄기 가지.
- `PUT /api/root`: 저장할 때 `at = datetime('now', 'localtime')`.
- `JUDGE` JSON 예시에 `"name":""`와 한 줄 "name은 그 사건을 가리키는 2~8자 한국어 명사구(예: 중력, 깃털 실험)". `gather()`가 `name: cleanName(v.name, 12)`를 함께 돌려주고 서버가 `records.name`에 넣는다. 같은 주제 가져오기(`INSERT … SELECT`)에 `name`을 더한다.
- `ai.rootNames({ pieces: [{ n, claim, name }], sets: [[n, …]] })` (Haiku 하나, `run()`):
  - 지시: `뿌리 그림에 쓸 이름을 짓는다. ${RULE} names: name이 빈 조각마다 그 사건을 가리키는 2~8자 명사구. groups: 각 묶음(번호 목록)마다 묶음 전체를 아우르는 더 큰 주제 이름 2~8자 하나. 조각의 글은 바꾸지 않는다. JSON만: {"names":{"1":""},"groups":[""]}`
  - 입력: 이름이 없는 조각과 묶음에 든 조각만, `n. [name] claim` 한 줄씩 + 묶음 목록. 결과는 `cleanName(x, 12)`로 거른다.
- `POST /api/root-names {sets}`: `sets`는 배열(30개 이하), 각 묶음은 서로 다른 정수 2~40개이고 모두 `pieces(db)`의 id. 아니면 400. 묶음 열쇠 = 오름차순 id를 `,`로 이은 것. 저장된 열쇠는 빼고, 이름 없는 조각(`records.name IS NULL`인 조각, 60개까지)도 없고 새 묶음도 없으면 **AI를 부르지 않고** `{}`. 있으면 `once('root-names')`로 한 번 불러 트랜잭션으로 `records.name`과 `root_groups`에 넣는다. 호출 기록은 `sprout_id = NULL`, who `'뿌리'`. 실패하면 502이고 아무것도 바꾸지 않는다. `root_notes`와 `records.claim`은 절대 건드리지 않는다.
- `GET /api/state`에 `rootNames: SELECT key, name FROM root_groups`.

### 4-3. 화면 (`#/roots`, `roots.js`)

v4 5절 그대로, 다음만 다르다.
- 조각 목록: `state.roots` 중 `year !== null` → `{ id, year, label: piece.name || shortName(piece), title: told(piece), tree: treeKey(새싹), mine: firstLine(note), leaf: LEAF_CLASS[leaf], sprout, branch }`. `shortName`은 이름을 짓기 전 잠깐만 쓰는 대체: `told()`의 첫 어절 두 개를 10자까지 (`…`).
- `lanes`: 모든 새싹을 정원(`KINDS` 순서, 목록 밖 정원은 뒤에 id 순) → 구역(`zonesOf` 순) → 새싹 id 순으로 늘어놓은 `treeKey`. 새 나무를 심으면 갈래 줄이 조금 옮겨지는 것은 받아들인다 (조각을 더할 때의 안정성은 v4대로 지킨다).
- `latest` = `at`이 가장 늦은 조각, 없으면 id가 가장 큰 조각. 갓 그은 선과 처음 고른 갈래가 이것.
- 주소 `#/roots/:pieceId`, 고를 때 `history.replaceState`. 이야기 제목 = 끝 조각 새싹 이름 → `#/sprout/:id`, 아래 줄 `정원 › 구역`. 이야기 줄 → `#/sprout/:sprout/:branch`. 꼬리표의 둘째 줄 `‹label›, ‹새싹 이름›`.
- 머리줄 `.bar`: Silva, `숲`(`#/`), `뿌리`(지금, `aria-current="page"`).
- 왼쪽 칸 발췌(1단계)에 v4 7-2의 "‹부모 이름›에서 이어짐"(`growPaperRoot`로 이 나무 첫 조각의 부모가 다른 나무일 때)과 "뿌리에서 이 갈래 보기"(`#/roots/‹이 나무의 마지막 조각 id›`)를 더한다.
- **이름 묶기**:
  1. `crowd(nodes, u)` (`paper-root.js`, DOM 없음): `drawNames`와 같은 너비 어림(글자 수 × 13u, 높이 16u, 간격 11u)과 같은 자리 순서(오른쪽 → 왼쪽 → 아래 → 위)로, 고른 조각 없이, x 순서로 끝 이름을 놓아 본다. 놓지 못한 이름이 있으면, 오른쪽 자리 상자가 서로 겹치는 끝 조각끼리 묶어(합집합) 놓지 못한 것이 하나 이상 든 2개 이상 묶음만 낸다. **u는 화면과 상관없는 고정값 1.7** (1366×768의 뿌리 종이 배율): 창 크기에 따라 AI 호출이 달라지지 않는다.
  2. 화면을 열 때 한 번: 이름 없는 조각이 있거나 `crowd` 묶음 중 `rootNames`에 없는 열쇠가 있으면 `POST /api/root-names` 후 상태를 다시 받아 그린다. 실패하면 이름은 v4처럼 숨긴 채 두고(이 화면에서 다시 시도하지 않음) 콘솔에만 남긴다. 사용자가 누른 것이 아니므로 오류 줄을 띄우지 않는다.
  3. 그리기: 이름이 있는 묶음은 구성원 이름을 숨기고, 구성원 중 `sub`가 가장 큰 조각 자리에 묶은 이름 하나(`text.name.group`, 바탕 13, 밑줄 점선)를 놓는다 (고른 조각 다음 순서). 고른 조각의 이름은 따로 늘 보인다.
  4. 묶은 이름은 `<g role="button" tabindex="0" aria-label="‹이름›: 묶은 이름, 누르면 원래 조각">`. 누르거나 Enter/Space → 오른쪽 이야기를 "묶음 보기"로: `h1` = 묶은 이름, 그 아래 구성원 조각을 연도순으로 시대 제목과 함께 (이야기 줄과 같은 모양, 같은 링크). 잉크 갈래는 그대로 둔다. 다른 마디나 갈래를 고르면 갈래 이야기로 돌아온다. 주소는 바꾸지 않는다.
- **빈 상태**: 그릴 조각이 없으면 종이에는 지표선과 장식 잔뿌리 부채(`fanRoots`, 글자 없음)만, SVG는 `aria-hidden`, 이야기 칸에는 `h1` "뿌리"와 지금 문장 하나(‘썰에서 “그래서요?”를 눌러 탐구하면 그 사건이 뿌리가 돼요.’). 조각 하나면 갈래 하나.

### 4-4. 테스트

1. `when()`: "기원전 350년경 …" → -350, "800년 …" → 800, 지금 검사 그대로.
2. `pieces()`: 펼친 조각의 `branch_id`가 썰의 가지, 마무리로 들어온 조각은 줄기 가지. `PUT /api/root` 뒤 `at`이 생긴다. 가짜 `gather`의 `name`이 `records.name`으로, 같은 주제 가져오기에서도 이름이 복사된다.
3. `POST /api/root-names`: 가짜 `rootNames`가 부른 수를 센다. 이름 없는 조각 둘 + 묶음 하나 → 1번 부르고 이름 저장. 같은 요청 다시 → 0번. 조각이 아닌 id, 하나짜리 묶음, 숫자 아닌 값 → 400. `broken`이면 502이고 `root_groups`·`records.name`·`root_notes`·`claim` 모두 그대로. 성공 뒤에도 `root_notes.note`와 `claim`이 바이트 단위로 같다.
4. `paper-root.js` (v4 `roots.html?check` 1~3을 옮김): 같은 입력 두 번 같은 문자열. 모든 연결에서 부모 연도 ≤ 자식. 모든 `strandOf`가 머리점에서 시작하고 연도가 줄지 않는다. 있는 나무에 조각 하나를 더해도 다른 조각의 x, y가 같다. 조각 0개, 1개에서 던지지 않는다. 그림 문자열에 조각 글자(`title`, `mine`)가 없다.
5. `crowd`: 같은 자리 근처의 끝 조각 셋 → 묶음 하나(셋), 멀리 떨어진 둘 → `[]`. 같은 입력이면 같은 결과.

### 4-5. 캡처 확인

임시 DB에 여러 나무, 시대가 다른 조각 열댓 개(이름이 겹치도록 같은 해 근처 셋 이상), 내 말 쓴 것과 안 쓴 것.
1. v4 10절의 1~8, 10, 16, 17을 `#/roots`에서 (시안 조절 대신 실제 조각으로).
2. 겹친 이름이 묶은 이름 하나로 보이고, 누르면 오른쪽에 원래 조각이 연도순으로 모두 나온다. 다시 열어도 AI를 부르지 않는다(서버 로그·가짜 AI 수).
3. 뿌리 화면에서 조각에 내 말을 적은 판으로 갔다가 돌아오면 그 갈래가 갓 그은 선으로 한 번 그어진다.
4. 빈 DB와 조각 하나짜리 DB.
5. 판·필기장 왼쪽 칸의 "뿌리에서 이 갈래 보기"가 그 갈래를 잉크로 고른 채 연다.

## 5. 3단계: 숲 (처음 화면)

### 5-1. 파일

| 파일 | 바꾸는 것 |
|---|---|
| `app/public/forest.js` (새), `forest.css` (새) | v4 `garden.js`·`garden.css`를 앱 화면 함수로 |
| `app/public/art.js` | `drawScene` 손질 (5-2), `PRESETS.meadow` |
| `app/ai.mjs` | `PLANT`이 목록에서 정원과 구역을 고름, `TALES`의 `garden`도 목록에서 |
| `app/server.mjs` | 심을 때 `zone` 저장 |
| `app/public/index.html` | `#/`, `#/garden/:id` = 숲. 옛 `home()`을 지운다. 마치기 화면의 나무를 `growTree`로 |
| `app/public/tree.js` (지움) | 쓰는 곳이 없어진다. `files`와 테스트 import에서도 뺀다 |

### 5-2. `drawScene` 손질 (그림은 과학·역사에서 v4와 같아야 한다)

1. 나무 `t.nodes`가 있으면 `parseBranches`를 건너뛴다. 앱은 늘 `stage = 'much'`, `much: false`.
2. 나무 메타에 `id`, `name`, `origin`(건너온 새싹 이름)을 그대로 실어 보낸다. 그림 문자열에는 넣지 않는다.
3. `place()`: 사분면은 `QUAD[species]`가 아니라 구역의 `q`. `q`가 `null`이면 사분면 검사 없이 섬 어디든. 나무 순서는 `t.order`(새싹 id) 순으로 정렬 → 새 나무를 심어도 있던 나무 자리가 그대로다.
4. `sci = kind === 'science'`, `hist = kind === 'history'`. 지금 `!sci`인 곳(돌담, 고목, 선돌, 노을, 역사 자리 제외, 옆면 그라디언트, 그림자 방향, 구름 그늘색)은 `hist`로. 연못·시냇물·폭포·연못가는 `sci` 그대로. 그래서 `meadow` = 섬, 풀, 덤불, 꽃, 돌, 구름뿐.
5. `zoneSpecies[q]`가 없으면 `'oak'` (`PRESETS.meadow`는 1단계에서 더함).

### 5-3. 서버, AI

- `PLANT`: "garden은 다음 중 하나: 과학, 수학, 역사, 사회, 철학, 예술, 기술, 그 밖. zone은 그 정원의 구역 중 하나, 맞는 곳이 없으면 \"그 밖\": " + `KINDS`에서 만든 목록 한 줄(과학의 생명과학은 "(의학 포함)", 지구과학은 "(우주 포함)"을 프롬프트에만 붙인다) + 스펙 0절 구역 기준 1~3을 두 줄로 + `JSON만: {"garden":"","zone":"","topic":""}`. 기존 정원 목록은 더 보내지 않는다 (`plant(words, gardens)`의 둘째 인자는 무시해도 된다).
- `plant` 결과 거르기: 목록에 없는 정원 → "그 밖". 구역은 `zonesOf(garden)`에 있고 "그 밖"이 아니면, 아니면 `null`.
- `POST /api/sprouts`: 사용자가 정원을 적었으면 그 이름(지금처럼 자유 글자). `zone`은 최종 정원이 AI가 고른 정원과 같을 때만. `newSprout`에 `zone` 인자.
- `TALES`의 `garden`(다른 정원의 새싹)도 같은 목록 안에서. `parseTales`가 목록 밖이면 "그 밖". 키운 새싹의 구역은 `null`.
- 예전 정원·새싹은 아무것도 고치지 않는다 (목록 밖 이름은 기본 풀밭의 "그 밖"으로 보일 뿐).

### 5-4. 화면 (`forest.js`)

v4 6절(머리줄, 섬, 꼬리표, 고리, 목차) 그대로, 다음만 다르다.
- 정원 단추: 실제 `gardens` 중 새싹이 있는 것을 `KINDS` 순서로, 목록 밖 이름은 그 뒤 id 순. `#/garden/:id`. `#/`는 마지막에 본 정원(`localStorage['silva:garden']`, 읽기·쓰기 try/catch), 없으면 가장 최근 새싹의 정원.
- 정원 그림: `drawScene({ id: kind.scene, preset: kind.scene, zones: zonesOf(name).map(z => ({ ...z, trees: 그 구역 새싹들 → { title: treeKey(s), id, name, origin, order: s.id, nodes: nodesOf(가지들), much: false } })) }, 'much')`. 나무 `a.tree`의 `href = '#/sprout/' + id`, `aria-label = '‹이름›, ‹구역›'`. 꼬리표 둘째 줄 = 구역, 건너온 새싹이면 `‹구역›, “‹원래 이름›”에서 건너옴`.
- 목차: 정원 → 구역(나무 있는 구역만) → 나무(`#/sprout/:id`) → 가지(줄기 아래부터, `#/sprout/:id/:branchId`, 빈 노트 `.empty`, 어긋난 `.bent`). 모든 정원이 들어간다.
- 씨앗: 입력 하나 + "심기" (`POST /api/sprouts`, `press`, 성공하면 `#/sprout/:id`). 502이면 오류 줄 옆에 정원 `select`(`KINDS` 여덟 + 목록 밖 기존 정원)가 나타나고 다시 심을 수 있다 (지금 동작: AI가 없어도 정원을 고르면 심긴다).
- 머리줄의 `뿌리` → `#/roots`.
- **빈 상태**: 새싹이 하나도 없으면 `meadow` 섬을 나무 없이 그리고, 정원 단추와 목차 단추는 숨긴다. 씨앗 입력만 있다. 안내문·견본 나무 없음.
- 마치기 화면: `drawTree(…)` 대신 왼쪽 칸과 같은 `growTree` 나무(`aside`의 함수를 같이 쓴다). 내 노트 화면은 그대로.

### 5-5. 테스트

1. 심기: 가짜 `plant`가 `{garden: '물리', zone: '물리학'}` → 정원 "그 밖", 구역 NULL. `{garden: '과학', zone: '물리학'}` → 저장. `{garden: '과학', zone: '고대'}` → NULL. 사용자가 "역사"를 적고 AI가 과학·물리학 → 역사, NULL. `parseTales`의 목록 밖 `garden` → "그 밖".
2. 예전 정원: 이름이 "생물학"인 정원과 새싹이 있는 DB를 열고 상태를 받아도 정원·새싹·가지·노트가 그대로이고 `kindOf('생물학').scene === 'meadow'`.
3. `drawScene` (v4 `index.html?check`를 옮김): `science`, `history`, `meadow` 각각 나무 0·1·여럿으로 던지지 않고, 두 번 그린 문자열이 같다. 새싹(더 큰 id)을 하나 더해도 있던 나무의 x, y가 같다. 왼쪽 칸 `growTree` 문자열이 숲에서 그 나무에 쓴 문자열과 같다 (v4 자체 확인 5). 가지 표식 수 = 가지 수. 문자열에 새싹·가지 이름이 없다.
4. `tree.js`의 `layout` 검사와 `rootLayout` 줄은 지우고, 3-5의 7과 이 3이 대신한다.

### 5-6. 캡처 확인

1. v4 `index.html#science/much`, `#history/little`과 같은 수준으로 채운 임시 DB의 과학·역사 정원을 나란히: 섬, 연못·시냇물 / 돌담·고목·노을, 구역 색 나무, 스크롤 없음.
2. 수학 등 기본 풀밭 정원: 섬과 풀만, 깨진 곳 없음. 목록 밖 이름의 예전 정원도 같다.
3. 목차: 접혀 있다가 열리면 정원 → 구역 → 나무 → 가지, 누르면 그 판·필기장. Esc로 닫히고 초점이 목차 단추로.
4. 나무에 올리면 이름(과 건너온 곳)만 보이고, 누르면 판.
5. 빈 DB: 빈 풀밭 섬과 씨앗 입력. 심으면 그 새싹 판으로 가고, 숲으로 돌아오면 떡잎 하나.
6. AI를 끈 상태로 심기 → 이유 + 정원 고르기 → 심김.
7. 키보드만으로 건너뛰기 → 정원 단추 → 나무 → 판. 1100px 미만·200%에서 가로 스크롤 없음.

## 6. 하지 않는 것

- 구역 규칙 5("그 밖"에 비슷한 나무 셋이면 새 구역 권하기), 구역 확대 화면, 수학·사회·철학·예술·기술의 고유 풍경
- 내 노트·마치기 화면의 새 디자인, 내 노트에 사진 보이기, 사진 설명 고치기, AI가 사진을 보기
- 꼬리표의 "너무 멀어요", 꼬리표 점선을 글 끝까지 잇기
- 뿌리 확대·축소, 묶음 보기의 주소, 뿌리 화면에서 글쓰기
- 다크 모드, 휴대폰 화면, 잔디 표시

## 7. 사용자가 정할 것 (기본값으로 먼저 만든다)

1. **예전 새싹의 구역:** 지금은 모두 "그 밖" 나무(참나무)로 보인다. 기본값은 판의 옮기기 폼에서 직접 고르기. 원하면 AI 한 번(약 1천 토큰)으로 한꺼번에 고르게 할 수 있다.
2. **꼬리표:** 승인한 필기장대로 "다 썼어요" 호출에 함께 받는다 (썰 호출마다 약 150토큰 더). 썰이 덜 흥미로워지면 뺀다.
3. **갓 그은 선의 뜻:** 데이터에 "언제 뿌리가 됐는지"가 없어 "가장 최근에 내 말로 적은 조각"으로 정했다.
4. **씨앗 정원 고르기:** 시안대로 평소에는 입력칸만 두고, AI가 실패했을 때만 정원 고르기가 나온다. 늘 보이게 할까?
5. **목록 밖 이름의 예전 정원:** 이름 그대로 기본 풀밭 정원으로 둔다. 새 목록의 정원으로 옮기는 것은 판에서 새싹마다 직접.

## 8. 사용자가 실제 노트로 확인하는 법 (구현자는 하지 않는다)

앱을 끈 뒤 복사본으로 켠다. 원본은 그대로다.

```
copy app\data\garden.db %TEMP%\silva-copy.db
set GARDEN_DB=%TEMP%\silva-copy.db
node app\server.mjs --open
```

복사본을 처음 열 때 열이 더해지며 `.backup`이 하나 생긴다. 확인이 끝나면 평소처럼 `start.cmd`로 켜면 원본에도 같은 백업 뒤 열이 더해진다.
