// 실험: 씨앗 하나 -> 한 번의 호출로 열매(지식카드) 여러 개 -> 3시간마다 하나씩 익는다.
// 사용법: node fruit.mjs <씨앗> [개수]   |   --all 을 붙이면 안 익은 것도 본다   |   node fruit.mjs --check
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert';
import { ask } from './claude.mjs';

const MODEL = process.env.STORY_MODEL || 'claude-haiku-5-5';
const RIPEN_MS = 3 * 60 * 60 * 1000;

const SYSTEM = `씨앗 주제의 지식카드를 한국어 해요체로 만든다. 카드끼리 겹치지 않고, 쉬운 것에서 한 걸음씩 깊어진다.
한 줄에 JSON 하나씩, 다른 글은 쓰지 않는다:
{"title":"궁금해지는 제목","story":"역사나 일상 이야기 서너 문장","question":"한 걸음 더 나아간 질문","legend":false,"keyword":"확인용 검색어"}
확실하지 않은 연도, 인물, 숫자, 어원은 쓰지 않는다. 일화나 전설이면 legend를 true로 하고 story에서도 전해지는 이야기라고 말한다.`;

// 첫 열매는 바로, 이후 3시간마다 하나. 시간으로 계산하므로 앱이 꺼져 있어도 되고 호출이 없다.
const ripe = (count, plantedAt, now) => Math.min(count, 1 + Math.floor((now - plantedAt) / RIPEN_MS));

// 형식이 깨진 줄은 버리고 나머지를 살린다.
function parseFruits(text) {
  return text.split('\n').flatMap((line) => {
    try {
      const f = JSON.parse(line.trim().replace(/,$/, ''));
      return f.title && f.story && f.question ? [f] : [];
    } catch { return []; }
  });
}

if (process.argv[2] === '--check') {
  assert.equal(ripe(8, 0, 0), 1);
  assert.equal(ripe(8, 0, RIPEN_MS - 1), 1);
  assert.equal(ripe(8, 0, RIPEN_MS), 2);
  assert.equal(ripe(8, 0, 1000 * RIPEN_MS), 8);
  assert.equal(parseFruits('```\n{"title":"a","story":"b","question":"c"},\n{깨짐\n```').length, 1);
  console.log('ok');
  process.exit(0);
}

const args = process.argv.slice(2).filter((a) => a !== '--all');
const [seed, n = '8'] = args;
if (!seed) {
  console.error('사용법: node fruit.mjs <씨앗> [개수] [--all]');
  process.exit(1);
}
const path = new URL('fruits.json', import.meta.url);
const garden = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};

if (!garden[seed]) {
  const res = ask(SYSTEM, `씨앗: ${seed}\n카드 ${Number(n)}개`, MODEL);
  const fruits = parseFruits(res.text);
  if (!fruits.length) throw new Error(`열매를 읽지 못했어요:\n${res.text}`);
  garden[seed] = { plantedAt: Date.now(), model: MODEL, tokens: res.tokens, usd: res.usd, fruits };
  writeFileSync(path, JSON.stringify(garden, null, 1));
}

const g = garden[seed];
const shown = process.argv.includes('--all') ? g.fruits.length : ripe(g.fruits.length, g.plantedAt, Date.now());
g.fruits.slice(0, shown).forEach((f, i) => {
  console.log(`\n[${i + 1}] ${f.title}  (${f.legend ? '시든 잎: 전해지는 이야기' : '말린 새잎: 확인 전'})\n${f.story}\n? ${f.question}\n찾아보기: ${f.keyword}`);
});
const t = g.tokens;
console.log(`\n익은 열매 ${shown}/${g.fruits.length} | 만들 때 토큰: 입력 ${t.input} + 출력 ${t.output} = ${t.total} (열매당 ${Math.round(t.total / g.fruits.length)}) | API였다면 $${g.usd?.toFixed(5)} | ${g.model}`);
