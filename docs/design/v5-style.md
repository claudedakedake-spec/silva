# Silva v5 스타일: 하나의 손으로 만든 사이트 (글꼴, 단추, 연결성)

구현자는 이 문서대로 `docs/design/v5-style/style.css` 한 파일을 만든다. 앱 CSS 뒤에 불러오는 덮어쓰기 층이고, 앱 마크업과 그림(숲 섬, 카드 판의 섬, 나무, 노트 줄, 연필 뿌리)은 바꾸지 않는다. 값은 아래 그대로 쓴다.

## 1. 방향

- **누구:** 혼자 쓰는 사람. 저녁에 PC 앞에서, 궁금한 것을 심고 공책에 내 말로 적고, 다음 날 숲과 뿌리가 자란 것을 본다.
- **하는 일:** 적기(필기장), 둘러보기(숲, 카드 판), 되짚기(뿌리).
- **느낌:** 하늘 아래 펼친 종이 공책과 연필. 화면마다 다른 앱이 아니라, 한 사람이 같은 종이, 같은 연필, 같은 나무판으로 만든 한 권의 책.
- **시그니처 – 연필 길표:** 갈 수 있는 글자는 모두 연필 점선 밑줄(올리면 실선), 지금 있는 곳은 모두 작은 잎 하나. 머리줄, 위치 줄, 글자 단추, 카드 제목, 목차가 같은 문법을 쓴다. 이름(새싹, 가지, 정원, 시대, 연도)만 바탕체로 쓰고, 나머지는 모두 돋움체다.
- **버리는 기본값:**
  1. Windows 글꼴 섞기(맑은 고딕 + 바탕 + Sitka) → 한 디자이너(류양희)가 짝으로 만든 고운바탕·고운돋움을 앱에 넣는다. 한국어판 Inter인 Pretendard도 쓰지 않는다(다른 AI도 같은 걸 고른다).
  2. 화면마다 다른 단추·그림자·둥글기(그라디언트 판, 8/10/8/9px 둥글기, 초록·갈색 그림자 22가지) → 단추 4가지, 그림자 색 하나, 높이 둘, 둥글기 셋.
  3. 쓰는 동안 공책을 두르는 굵은 초록 상자(입력 양식처럼 보인다) → 공책의 붉은 여백선이 초록으로 바뀐다.

## 2. 글꼴

| 역할 | 글꼴 | 파일 | 이유 |
|---|---|---|---|
| 본문, UI, 노트 글 (`--body`) | 고운돋움 Regular | `fonts/GowunDodum-Regular.ttf` | 붓 끝이 조금 남은 돋움. 연필 손글씨 세계와 맞고, 13px에서도 읽힌다 |
| 이름, 제목, 연도 (`--name`, `--year`) | 고운바탕 Regular | `fonts/GowunBatang-Regular.ttf` | 같은 뼈대의 바탕. Windows 바탕보다 획이 굵고 부드러워 팻말·카드 제목이 가늘게 뜨지 않는다 |

두 개만 쓴다. 고운바탕 Bold, 나눔명조, Pretendard는 넣지 않는다. 두 글꼴 모두 400 하나뿐이라 **굵기로 강조하지 않는다**: 강조(`strong`, `b`)는 굵게가 아니라 바탕체로 바꾼다. 가짜 굵기를 막으려고 `html`에만 `font-synthesis-weight: none`을 건다(대체 글꼴 맑은 고딕은 진짜 Bold가 있어 안전하다).

```css
@font-face { font-family: "Gowun Dodum"; src: url("fonts/GowunDodum-Regular.ttf") format("truetype"); font-weight: 400; font-display: block; }
@font-face { font-family: "Gowun Batang"; src: url("fonts/GowunBatang-Regular.ttf") format("truetype"); font-weight: 400; font-display: block; }
```

`block`인 이유: 판은 카드 높이를 재서 섬과 오솔길을 그린다. 글꼴이 늦게 바뀌면 길이 카드와 어긋난다(아래 "나중에 적용할 때" 2번이 근본 해결).

## 3. 토큰 (`style.css`의 `:root`)

```css
:root {
  --body: "Gowun Dodum", "Malgun Gothic", "맑은 고딕", sans-serif;
  --name: "Gowun Batang", "Batang", "바탕", serif;
  --year: var(--name);
  /* 글자 크기: 다섯 개뿐 (13 · 15 · 17 · 20 · 24px) */
  --t-caption: .8125rem; --t-ui: .9375rem; --t-read: 1.0625rem; --t-heading: 1.25rem; --t-title: 1.5rem;
  /* UI 색: 기존 팔레트에서 고른 것만. 그림 색(하늘·풀·흙·길·팻말·구역·잎)은 그대로 둔다 */
  --rim: #9C8B70;        /* 단추·입력칸 테두리, 빈 카드 점선 (종이 위 3.25:1) */
  --crease: #D6CBB6;     /* 단추 밑 두께, kbd, 옅은 구분 */
  --paper-deep: #F6F1E4; /* 종이 단추 올림 */
  --moss-wash: #E7F0EA;  /* 눌린 단추(aria-pressed) */
  --plank-edge: #5A3A22; /* 나무판 단추 테두리와 두께 */
  --tab-edge: #C7A83F;   /* 띠지 단추 테두리 */
  --shade: 60 40 20;     /* 모든 그림자의 색 하나 */
  --lift-1: 0 1px 1px rgb(var(--shade) / .14), 0 6px 14px -8px rgb(var(--shade) / .32);
  --lift-2: 0 1px 2px rgb(var(--shade) / .16), 0 16px 32px -12px rgb(var(--shade) / .40);
  --card-shadow: var(--lift-1); --page-shadow: var(--lift-1); --paper-shadow: var(--lift-2);
  --r-paper: 3px; --r-control: 6px; --r-round: 999px;
  --h-control: 36px; --h-compact: 32px;
  --focus: var(--moss);
}
html[data-garden=history] body.forest-page, body[data-garden=history] { --focus: var(--graphite); }
```

- **글자 역할 (크기 / 줄 높이 / 글꼴):** 꼬리말 13/1.45 돋움 · UI 15/1.5 돋움 · 읽기 17/1.6 돋움(줄 친 종이 위에서는 32px) · 이름 17/1.4 바탕 · 머리 20/1.3 바탕 · 제목 24/1.25 바탕, `letter-spacing: -.01em`(종이 위 32px). 연도와 목차의 나무 이름만 바탕 15px. 위계는 크기보다 글꼴(바탕/돋움)과 색(`--graphite` / `--graphite-soft`)으로 만든다.
- **글자 색 셋:** `--graphite` 본문(종이 위 12.5:1), `--graphite-soft` 보조(6.2:1), `--pencil` 선과 밑줄만.
- **강조색 하나:** `--moss` (초점, 링크, 눌림, 쓰는 중). `--ink`(파란 잉크)는 뿌리 화면의 갈래에만.
- **목소리 색:** `--tab`(노란 띠지), `--memo`(분홍 메모) = 도우미가 붙인 것. 내가 쓴 것은 종이와 연필.
- **폐기:** `#1D6B4C` `#1D5C45` `#E6F1E9` `#8FAE93`(옛 화면) → `--moss`·`--paper`·`--rim`. `#B9AC94` → 테두리면 `--rim`, kbd면 `--crease`. `#4A3A2A`(단추 글자) → `--graphite`. `#FFFDF7`(입력칸) → `--paper`. `#FAE08A` → 쓰지 않음. `rgb(40 60 20 / …)` `rgb(80 60 30 / …)` `rgb(70 90 40 / …)` 그림자 → `--shade`. 사진 액자 `#fff`와 그림판 채움(JS)은 그대로.
- **간격:** 4px 단위, `4 · 8 · 12 · 16 · 24 · 32`만. 머리줄 묶음 사이 24, 묶음 안 16, 단추 사이 8. 노트 32px 줄 격자와 그림 좌표는 건드리지 않는다.
- **둥글기:** 종이(카드, 공책, 쪽지, 패널, 꼬리표, 뿌리 종이) 3px · 조작(단추, 입력칸, 도우미, 건너뛰기) 6px · 돌(카드의 `+`, 접기) 999px. 띠지의 `clip-path` 모양은 그대로.
- **깊이 전략 하나 – 종이 그림자:** 같은 색(`--shade`)의 부드러운 그림자, 높이 둘. `--lift-1` = 놓인 종이(카드, 공책, 쪽지, 뿌리 종이, 왼쪽 칸). `--lift-2` = 위로 뜬 것(도우미 패널, 목차, 꼬리말 풍선, 끄는 중인 카드, 건너뛰기 링크). 단추는 그림자가 아니라 두께: `0 2px 0` 단색 한 줄. 입력칸만 안쪽 `inset 0 1px 2px rgb(var(--shade) / .12)`. 팻말의 그림자는 그림이라 그대로.
- **초점 고리:** `outline: 2px solid var(--focus); outline-offset: 2px` 하나. 카드는 카드 둘레에(offset 3px). 공책 글칸은 고리 대신 여백선이 `--moss` 3px로. SVG 안(숲 나무 고리, 뿌리 마디)은 지금처럼 `--ink`·흰 고리. 역사 정원 노을 위에서는 모스가 2.7:1이라 `--graphite`(5.5:1).

## 4. 단추

| 변형 | 쓰임 | 기본 | 올림 | 누름 `:active` | 초점 | 꺼짐 `:disabled` (기다리는 중) | 눌림 `[aria-pressed=true]` |
|---|---|---|---|---|---|---|---|
| **판** (주) | 한 칸에 하나, 보내고 심는 행동 | 바탕 `--plank`, 글자 `--plank-text`(5.2:1), 테두리 1px `--plank-edge`, 두께 `0 2px 0 --plank-edge` | 바탕 `--plank-deep` | `translate: 0 1px`, 두께 1px | 공통 고리 | 투명도 .55, `cursor: progress`, 움직임 없음 | 없음 |
| **쪽지** (보조) | 나머지 행동 | 바탕 `--paper`, 글자 `--graphite`, 테두리 1px `--rim`, 두께 `0 2px 0 --crease` | 바탕 `--paper-deep` | 위와 같음 | 공통 | 위와 같음 | 테두리 `--moss`, 바탕 `--moss-wash`, 글자 `--moss` |
| **글자** | 이동, 조용한 행동 | 글자 `--graphite`, 밑줄 1px 점선 `--pencil` (머리줄 안에서는 밑줄 없음) | 실선 (머리줄은 점선 생김) | 없음 | 공통 | 투명도 .55 | 지금 있는 곳 = 잎 |
| **돌** | 카드의 `+`, 접기 | 지금 크기(24px) 종이 동그라미, 테두리 `--rim`, 글자 `--turf-edge`, 두께 `0 2px 0 rgb(var(--shade) / .25)` | 바탕 `--paper-deep` | 위와 같음 | 공통 | — | — |

- 크기 둘: 기본 높이 36px, 안쪽 `0 16px` / 작음 32px, `0 12px`. 글자는 둘 다 15px 돋움, `line-height: 1`. 글이 길어 줄바꿈되는 단추는 `height: auto; min-height: 32px; padding: 6px 12px; line-height: 1.4`.
- 돌은 보이는 크기 24px 그대로, 누르는 곳만 `::before { inset: -10px }`로 44px.
- 띠지(썰 띠지, 꼬리표 요약)는 단추가 아니라 도우미의 목소리다. 모양 그대로, 글자만 역할 크기로. 같은 목소리의 단추 하나(`.first-ask`)만 띠지 색을 입는다.

```css
.btn { height: var(--h-control); padding: 0 16px; border: 1px solid var(--rim); border-radius: var(--r-control); background: var(--paper); box-shadow: 0 2px 0 var(--crease); color: var(--graphite); font: var(--t-ui)/1 var(--body); transition: background-color .12s; }
.btn:hover { background: var(--paper-deep); }
.btn:active { translate: 0 1px; box-shadow: 0 1px 0 var(--crease); }
.btn[aria-pressed="true"], .attach .btn[aria-pressed="true"] { border-color: var(--moss); background: var(--moss-wash); color: var(--moss); }
.btn.primary, .under > .actions > .btn { border-color: var(--plank-edge); background: var(--plank); color: var(--plank-text); box-shadow: 0 2px 0 var(--plank-edge); }
.btn.primary:hover, .under > .actions > .btn:hover { background: var(--plank-deep); filter: none; }
.btn.primary:active, .under > .actions > .btn:active { box-shadow: 0 1px 0 var(--plank-edge); }
.btn:disabled, .btn:disabled:hover, .btn:disabled:active { opacity: .55; translate: none; cursor: progress; }
.actions .btn, .suggest .btn, .move .btn, .seed .btn, .foot .actions .btn, .ground-finish .btn { height: var(--h-compact); padding: 0 12px; font-size: var(--t-ui); }
.ground-finish .btn, .tail .btn, .chat .btn, .ladder .choices .btn, .stuck-note, .first-ask { height: auto; min-height: var(--h-compact); padding: 6px 12px; line-height: 1.4; font-size: var(--t-ui); }
.first-ask { border-color: var(--tab-edge); background: var(--tab); color: var(--graphite); box-shadow: 0 2px 0 var(--tab-edge); }
.first-ask:hover { background: var(--tab); filter: brightness(1.04); }
.text-btn { font: inherit; color: var(--graphite); border-bottom: 1px dotted var(--pencil); }
.text-btn:hover { border-bottom-style: solid; }
.sketches figure .btn { height: auto; padding: 0; border: 0; border-bottom: 1px dotted var(--pencil); border-radius: 0; background: none; box-shadow: none; font-size: var(--t-caption); line-height: 1.4; }
.card .add, .card .fold { border-color: var(--rim); border-radius: var(--r-round); box-shadow: 0 2px 0 rgb(var(--shade) / .25); color: var(--turf-edge); font-family: var(--body); }
.card .add { font-size: var(--t-read); } .card .fold { font-size: var(--t-caption); }
.card .add:hover, .card .fold:hover { background: var(--paper-deep); }
.card .add::before, .card .fold::before { content: ""; position: absolute; inset: -10px; }
```

| 지금의 단추 (문맥 · 셀렉터) | 변형 · 크기 |
|---|---|
| 심기 `.seed .btn.primary` · 사다리 보내기 · 꼬리표 보내기 · 썰 "가지로 키우기/새 새싹으로" · 붙이기 (`.actions .btn.primary`) | 판 · 작음 |
| 이해했어요, 나무에 합치기 `.under > .actions > .btn` (class 없음) | 판 · 작음 (CSS로) |
| 뻗기 `.under form .btn` · 다시 보내기 `.ladder > .btn` · 그래서요? `.ribbon .body > .btn` | 쪽지 · 기본 |
| 모르겠어요·건너뛰기·너무 멀어요·지우기·미네르바에게 묻기·가지로 키우기(꼬리표)·옮기기/여기 둘래요(잉그리스)·그만두기·사진 붙이기·그리기 (`.actions .btn`, `.foot .actions .btn`) | 쪽지 · 작음 |
| 이 이름으로·그대로 둘래요 `.suggest .btn` · 정원 옮기기 `.move .btn` | 쪽지 · 작음 |
| 마무리하기 `.ground-finish .btn` · 보기 `.ladder .choices .btn` · 어긋난 가지로 남기기 `.chat .btn` | 쪽지 · 작음, 줄바꿈 |
| 펜/지우개 `.attach .btn[aria-pressed]` | 쪽지 + 눌림 |
| 사진 지우기 `.sketches figure .btn` | 글자 (13px) |
| 호문쿨루스에게 첫 이야기 듣기 `.first-ask` | 쪽지 모양, 띠지 색 |
| 다시 살펴보기 `.meta .text-btn` · 띠지로/사다리로 가기 `.crumbs .text-btn` · 사다리 오르기/내려가기 · 그 말이 아니야 · 그대로 둘래요(사다리) · 호문쿨루스 부르기/미네르바에게 묻기 `.by-hand .text-btn` | 글자 |
| 목차 `#toc-btn` · 숲/뿌리 `.views a` · 정원 `.gardens button` · 내 노트/마치기 `.top .end > a.text-btn` | 글자 (머리줄형) + 잎 |
| 목차의 정원 `#toc .g > summary button` | 글자 (이름 17 바탕) + 잎 |
| 도우미 `.helpers > summary` | 쪽지 · 작음 |
| 카드 `+` `.card .add` · 접기 `.card .fold` | 돌 |
| 펼침 줄 (`.care`, `.ground`, `.digest`, `.source`, 지난 대화의 `summary`) | 그대로 (기본 ▸ 표시), 글자만 역할 크기 |

## 5. 화면별 규칙: 한 제품으로 읽히게

- **공통 머리줄:** 모든 화면에서 높이 56px, 좌우 24px, 하늘 위에 바로(배경 없음). 순서: [목차] Silva · 화면(숲, 뿌리) · 위치/정원 · (빈 칸) · 행동(심기, 내 노트, 마치기) · **도우미는 늘 맨 오른쪽**. Silva = 바탕 20px. 나머지 = 돋움 15px, 밑줄 없음, 올리면 점선, 지금 있는 곳은 기존 잎(`::after`). 위치 줄(`과학 › 그 밖`)만 경로라서 처음부터 점선 밑줄. 뿌리 화면은 풀·흙 띠(그림) 때문에 72px이지만 글자 띠는 위 12–44px로 다른 화면과 같은 높이에 놓는다.
- **숲:** 그림은 손대지 않는다. 바뀌는 것은 머리줄 글자, 씨앗 입력(작음 32px, 15px), 심기(판·작음), 꼬리말 풍선(종이 3px, `--lift-2`, 이름 17 바탕 + 꼬리말 13), 목차 패널(같은 종이, 정원 17 바탕, 구역 15, 나무 15 바탕, 가지 13).
- **카드 판:** 섬, 오솔길, 카드 모양·크기는 그대로. 카드 제목 20 바탕, 줄기 카드 24 바탕, 빈 카드 제목 17 바탕(점선 테두리 `--rim`), 미리보기 13 `--graphite-soft`, 어긋난 가지 표시 13. 카드 둥글기 3px, 그림자 `--lift-1`, 끄는 중 `--lift-2`. 왼쪽 칸: 팻말 20 바탕, 처음 질문·범례·뿌리 발췌·쪽지 13, 연도 15 바탕, "이 나무 돌보기" 15 돋움.
- **필기장:** 줄 친 종이·붉은 여백선·띠지·꼬리표 모양 그대로. 제목 24 바탕(32px 줄), 글 17 돋움(32px 줄), 발 13, 사진·그리기는 쪽지 작음, 호문쿨루스/미네르바 부르기는 글자 15. 띠지 제목·본문·메모 15, 띠지의 질문과 사다리의 질문 17 바탕(이 화면의 초점). 사다리·메모·잉그리스의 작은 제목은 꼬리말 13 `--graphite-soft` 돋움. 아래 쪽지들의 기울기는 그대로, 둥글기 3px, `--lift-1`.
- **뿌리:** 연필 뿌리 그림과 잉크 갈래는 그대로(SVG 글자는 `--name` 토큰을 따라 고운바탕이 된다). 이야기 칸 제목 24 바탕, 위치 13, 시대 17 바탕 `--graphite-soft`, 연도 15 바탕, 내 글 17 돋움, 아직 안 쓴 것 15 `--graphite-soft`, 나무 이름 13. 두 종이 모두 3px, `--lift-1`.
- 옛 화면(내 노트, 마치기)은 범위 밖. 전역 규칙(글꼴, 단추, 입력칸, 초점)만 따라온다.

## 6. 셀렉터별 덮어쓰기 (2·3·4절 다음에 이어 쓴다)

명시도 규칙: `style.css`는 맨 뒤에 오므로 **같은 명시도면 이긴다.** 그래서 원래 셀렉터를 그대로 따라 쓰고, `!important`와 `:where()`는 쓰지 않는다. `style.css`는 화면 CSS와 달리 늘 켜져 있으므로, `.bar`·`.tip`처럼 두 화면에 같은 이름이 있는 것은 `body` class(`.forest-page` `.board-page` `.note-page` `.roots-page`)로 묶는다. `#toc …`는 id를 넣어야 이긴다. `.ladder .folded`, `[hidden]`의 `!important`는 건드리지 않는다.

```css
html { font-synthesis-weight: none; -webkit-font-smoothing: antialiased; }
body { font-family: var(--body); }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
h1, h2, h3, strong, b { font-weight: 400; }
strong, b { font-family: var(--name); }
.skip { border-radius: var(--r-control); box-shadow: var(--lift-2); }
kbd { font: var(--t-caption)/1.4 var(--body); border-color: var(--crease); border-radius: var(--r-paper); box-shadow: 0 1px 0 var(--crease); }
/* 입력칸 */
input:not([type]), input[type=text], select, textarea { border: 1px solid var(--rim); border-radius: var(--r-control); background: var(--paper); box-shadow: inset 0 1px 2px rgb(var(--shade) / .12); font: var(--t-ui)/1.5 var(--body); }
input:not([type]), input[type=text], select { height: var(--h-control); }
.seed input[type=text], .seed select, .helpers select { height: var(--h-compact); font-size: var(--t-ui); }
.card input { font-size: var(--t-ui); }
.ladder textarea { font: var(--t-ui)/1.6 var(--body); }
.paper .tail textarea { font: var(--t-caption)/1.5 var(--body); }
/* 머리줄 */
.brand { font: var(--t-heading)/1 var(--name); }
.views { gap: 16px; }
.views a, .gardens button, .top .end > a.text-btn, .forest-page .bar > .text-btn { padding: 4px 0; border: 0; font: var(--t-ui)/1.5 var(--body); color: var(--graphite); text-decoration: none; }
.views a:hover, .gardens button:hover, .top .end > a.text-btn:hover, .forest-page .bar > .text-btn:hover { text-decoration: underline dotted var(--pencil) 1px; text-underline-offset: 5px; }
.forest-page .bar { gap: 24px; } .gardens { gap: 16px; margin-left: 0; }
.crumbs a { border-bottom: 0; text-decoration: underline dotted var(--pencil) 1px; text-underline-offset: 5px; }
.crumbs a:hover { text-decoration-style: solid; }
.crumbs li + li::before { color: var(--graphite-soft); }
.helpers { font: var(--t-ui)/1.5 var(--body); }
.helpers > summary { display: flex; align-items: center; height: var(--h-compact); padding: 0 12px; border: 1px solid var(--rim); border-radius: var(--r-control); box-shadow: 0 2px 0 var(--crease); }
.helpers > summary:hover { background: var(--paper-deep); }
.helpers small { font-size: var(--t-caption); font-variant-numeric: tabular-nums; }
.helpers .panel { border-radius: var(--r-paper); box-shadow: var(--lift-2); }
.helpers p, .helpers select { font-size: var(--t-caption); }
.roots-page .bar { align-items: flex-start; padding-top: 12px; gap: 24px; }
.roots-page .bar > .brand, .roots-page .bar > .views, .roots-page .bar > .views a { line-height: 32px; }
.roots-page .bar > .helpers { margin-left: auto; }
.roots-page .bar > .helpers > summary { padding-block: 0; }
/* 숲 */
.forest-page .tip, #toc, .seed-note { border-radius: var(--r-paper); box-shadow: var(--lift-2); }
.forest-page .tip b { font: var(--t-read)/1.4 var(--name); }
.forest-page .tip span, .seed-note, #toc li { font-size: var(--t-caption); }
#toc .g > summary button { position: relative; font: var(--t-read) var(--name); }
#toc .g > summary button[aria-current=true] { box-shadow: none; }
#toc .g > summary button[aria-current=true]::after { content: ""; position: absolute; left: 50%; bottom: -5px; width: 10px; height: 6px; margin-left: -5px; background: var(--turf-edge); border-radius: 0 100% 0 100%; }
#toc .z > summary { font-size: var(--t-ui); }
#toc .t > summary a { font: var(--t-ui) var(--name); }
/* 판과 왼쪽 칸 */
.card { border-radius: var(--r-paper); }
.card h2 { font-size: var(--t-heading); line-height: 1.3; }
.card.trunk h2 { font-size: var(--t-title); line-height: 1.25; letter-spacing: -.01em; }
.card.empty { border-color: var(--rim); }
.card.empty h2 { font-size: var(--t-read); line-height: 1.4; }
.card .preview, .card.empty p, .stray-label { font-size: var(--t-caption); line-height: 1.45; }
.card:has(h2 a:focus-visible) { outline: 2px solid var(--focus); outline-offset: 3px; }
.card.dragging { box-shadow: var(--lift-2); }
.split aside { box-shadow: 8px 0 16px -12px rgb(var(--shade) / .35); }
.sign { font-size: var(--t-heading); }
.first-words, .other-root, .legend, .meta, .suggest, .care, .move, .error, .to-roots, .ingress, .ground ol > li, .ground > div > p { font-size: var(--t-caption); }
.ground .when { font: var(--t-ui) var(--year); }
.care summary { font: var(--t-ui) var(--body); }
.suggest { border-color: var(--rim); border-radius: var(--r-paper); }
.suggest strong { font: var(--t-read)/1.4 var(--name); }
.ingress h2, .memo h2, .ladder h2 { font: var(--t-caption)/1.5 var(--body); color: var(--graphite-soft); }
/* 필기장 */
.note-grid > aside, .paper, .memo, .under > section, .under > form, .under > div > details, .under > .actions:not(:empty) { border-radius: var(--r-paper); }
.memo, .under > section, .under > form, .under > div > details, .under > .actions:not(:empty) { box-shadow: var(--lift-1); }
.paper h1 { font-size: var(--t-title); line-height: 32px; letter-spacing: -.01em; }
.paper textarea, .mirror { font: var(--t-read)/32px var(--body); }
.paper:has(> textarea:focus) { outline: none; }
.paper:has(> textarea:focus)::before { width: 3px; background: var(--moss); }
.foot, .tail, .tail .chat, .sketches figcaption { font-size: var(--t-caption); }
.foot .by-hand { font-size: var(--t-ui); }
.ribbon summary, .ribbon .body, .memo, .ladder .fix { font-size: var(--t-ui); }
.ribbon .other, .ribbon .source, .ribbon .source summary, .ladder .heard, .ladder .born, .ladder .hint, .ladder .digest { font-size: var(--t-caption); }
.ribbon .question, .ladder .question { font: var(--t-read)/1.6 var(--name); }
.ladder h2 .text-btn { font: var(--t-caption) var(--body); }
/* 뿌리 */
.sheet, .story { border-radius: var(--r-paper); box-shadow: var(--lift-1); }
.roots-page .tip { border-radius: var(--r-paper); box-shadow: var(--lift-2); }
.roots-page .tip b { font: var(--t-read)/1.4 var(--name); }
.story h1 { font-size: var(--t-title); letter-spacing: -.01em; }
.story .where, .story .tree, .roots-page .tip span { font-size: var(--t-caption); }
.story h2 { font-size: var(--t-read); }
.story .say { font-size: var(--t-read); } .story .say.blank { font-size: var(--t-ui); }
```

조심할 곳: `.paper textarea`와 `.mirror`는 **반드시 같은 글꼴·줄 높이**(꼬리표가 거울로 줄 위치를 잰다). `.paper`의 안쪽 여백은 바꾸지 않는다(`.foot`의 음수 여백이 거기에 맞춰져 있다). 카드의 폭(232/280px)과 `min-height`도 그대로(섬이 카드 크기로 그려진다). 뿌리 이름 겹침 계산(`nameWidth`)은 한글 1em 가정이라 고운바탕에서도 맞다.

**미리보기 방법 (구현자):** 1366×768로, 이 시안과 같은 방식(임시 DB, 가짜 AI, 4173이 아닌 포트)으로 앱을 띄운다. `docs/design/v5-style/`을 다른 포트에서 `Access-Control-Allow-Origin: *`로 내주고, 화면마다 이동한 뒤 `<link rel="stylesheet" href="http://127.0.0.1:포트/style.css">`를 `document.head`에 넣는다. 판은 글꼴이 온 뒤 같은 주소로 한 번 더 이동해 섬을 다시 그리게 하고 캡처한다.

**나중에 적용할 때 (마크업·서버, 최소):**

1. `fonts/` 두 파일을 `app/public/fonts/`로, `style.css`를 `app/public/`으로 복사. `index.html` `<head>` 맨 끝에 `<link rel="stylesheet" href="/style.css">`. `server.mjs`의 `files`에 `/style.css`와 글꼴 두 경로(`font/ttf`). 서버가 모든 파일에 `cache-control: no-store`를 붙이므로 글꼴 두 경로만 `max-age=31536000`으로(약 15.6MB를 새로고침마다 다시 받지 않게).
2. `index.html`의 `route()` 첫 줄 근처에서 한 번: `await Promise.all([document.fonts.load('16px "Gowun Dodum"'), document.fonts.load('16px "Gowun Batang"')]).catch(() => {})`. 카드 높이를 잴 때 글꼴이 이미 와 있게 한다.
3. `head()`: 판·필기장 머리줄에도 숲·뿌리 화면처럼 `.views` 링크(숲, 뿌리)를 Silva 바로 뒤에 넣는다. 지금은 판·필기장에서만 숲/뿌리로 가는 링크가 없어 화면끼리 이어지지 않는다.

## 7. 완료 확인

- [ ] 네 화면 모두에서 `document.fonts`에 고운돋움·고운바탕이 `loaded`. 계산된 `font-family`가 맑은 고딕·바탕·Sitka인 글자가 없다. 가짜 굵기 없음(계산된 `font-weight`가 400이 아닌 글자 0개).
- [ ] 화면마다 계산된 `font-size`가 13/15/17/20/24px 안에 든다(SVG 그림 글자 제외). `border-radius`는 0/3/6px/동그라미(+띠지 `clip-path`), `box-shadow`는 `--lift-1`·`--lift-2`·단추 두께·입력칸 안쪽·팻말(그림)뿐.
- [ ] 4절 표의 모든 단추가 그 변형으로 보이고, 기본·올림·누름·초점·꺼짐 상태가 화면마다 같다. 펜/지우개 눌림이 모스색.
- [ ] 머리줄: 네 화면에서 Silva가 같은 자리·크기, 도우미가 늘 맨 오른쪽, 지금 화면에 잎. 뿌리 화면의 Silva·숲·뿌리가 한 줄 높이에 정렬.
- [ ] 키보드만: 건너뛰기 → 머리줄 → 도우미(Esc로 닫힘) → 카드(카드 둘레 고리) → `+`·접기 → 필기장 글칸(여백선이 초록 3px) → 띠지·꼬리표 요약 → 사다리 입력칸 → 뿌리의 갈래(잉크 고리)·이야기 링크 → 숲의 나무(흰 고리)·목차. 모든 고리가 보이고, 역사 정원 노을 위에서는 흑연색.
- [ ] 대비(계산함): `--graphite`/`--paper` 12.5, `--graphite-soft`/`--paper` 6.2, `--graphite-soft`/`--paper-deep` 5.6, `--plank-text`/`--plank` 5.2, `--moss`/`--moss-wash` 5.4, `--graphite`/`--tab` 9.1, `--graphite`/노을 하늘 `#C7A0B4` 5.5, `--graphite`/`--sky-hi` 8.9. 경계: `--rim`/`--paper` 3.25, `--moss`/`--paper` 6.2, `--moss`/`--sky-hi` 4.4, `--graphite`(역사 초점)/`#C7A0B4` 5.5. 노을 위에 `--graphite-soft`(2.7)나 `--moss` 글자를 두지 않는다.
- [ ] 판: 글꼴이 온 뒤에도 오솔길이 카드 가운데에 닿고 카드가 섬 안에 있다(두 번 새로고침해 비교). 필기장: 긴 글에서 꼬리표가 그 줄 옆. 글자가 줄 위에 앉는다.
- [ ] 그림 변화 없음: 숲 섬, 판의 섬, 나무, 뿌리 그림을 전후 캡처로 비교. 1366×768, 1920×1080, 폭 1100px 미만에서 가로 스크롤 없음.
- [ ] `docs/design/v5-style/style.css` 한 파일만 새로 생겼고 앱 파일은 그대로.
