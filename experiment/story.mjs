// 실험: 내 노트 + 카드 -> 썰. 구독으로 로그인한 claude -p 를 쓴다.
// 사용법: node story.mjs <카드> "<내 노트>" ["<내 대답>"]   |   node story.mjs --check
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert';
import { ask, tokens } from './claude.mjs';

const here = (name) => new URL(name, import.meta.url);
const cards = JSON.parse(readFileSync(here('cards.json'), 'utf8'));
const MODEL = process.env.STORY_MODEL || 'claude-haiku-5-5';
const LEAF = { fresh: '생생한 잎', yellow: '바랜 잎', withered: '시든 잎', new: '말린 새잎(확인 전)' };

const SYSTEM = `너는 함께 배우는 친구다. 한국어 해요체. 아래 사실 밖의 역사나 인물, 숫자를 지어내지 않는다.
[전설]은 "떠도는 얘기로는"처럼 말하고 [사실]과 섞지 않는다. 노트에 틀린 내용이 있으면 첫 줄에 부드럽게 바로 알려준다.
노트에 있는 말로 풀고, 새 용어는 한두 개만 쉬운 설명과 함께 쓴다.
썰: 서너 문장의 이야기 뒤에, 노트에서 딱 한 걸음 더 나아간 질문 하나. 출처, 제목, 머리말, 맺음말은 쓰지 않는다.
수식, 기호, 노트 수준을 넘는 계산은 쓰지 않고 말로 푼다. 질문은 노트를 쓴 사람이 직접 시도해 볼 수 있는 것이어야 한다.
오래 고민하지 말고 바로 쓴다.
대답이 주어지면 썰 대신: 맞은 점 한 문장, 비어 있는 점 한 문장, 질문 하나 이하.`;

// 출처 URL은 모델에 보내지 않는다(토큰 낭비). 잎 색은 모델이 아니라 카드가 정한다.
function buildPrompt(card, note, answer) {
  const facts = card.claims.map((c) => `${c.leaf === 'withered' ? '[전설]' : '[사실]'} ${c.text}`);
  return [`핵심: ${card.idea}`, ...facts, `용어: ${card.terms.join(', ')}`, `노트: ${note}`, answer && `대답: ${answer}`]
    .filter(Boolean).join('\n');
}

if (process.argv[2] === '--check') {
  const p = buildPrompt(cards.irrational, '노트다');
  assert(p.includes('[전설]') && p.includes('[사실]') && p.includes('노트: 노트다'));
  assert(!p.includes('http') && !p.includes('대답:'));
  assert.deepStrictEqual(tokens({ input_tokens: 1, cache_read_input_tokens: 2, output_tokens: 3 }), { input: 3, cached: 2, output: 3, total: 6 });
  for (const c of Object.values(cards)) {
    assert(c.before.every((b) => cards[b]), `${c.title}: 없는 선행 카드`);
    assert(c.claims.every((x) => LEAF[x.leaf] && x.sources.length));
  }
  console.log('ok');
  process.exit(0);
}

const [id, note, answer] = process.argv.slice(2);
if (!cards[id] || !note) {
  console.error(`사용법: node story.mjs <${Object.keys(cards).join('|')}> "<내 노트>" ["<내 대답>"]`);
  process.exit(1);
}
const prompt = buildPrompt(cards[id], note, answer);
// 같은 요청은 저장한 답을 다시 쓴다 (토큰 0).
const cachePath = here('cache.json');
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {};
const key = createHash('sha256').update(MODEL + SYSTEM + prompt).digest('hex');
const hit = cache[key];
const res = hit || ask(SYSTEM, prompt, MODEL);

console.log(`\n${res.text}\n`);
console.log(cards[id].claims.map((c) => `  ${LEAF[c.leaf]}: ${c.text}`).join('\n'));
if (hit) {
  console.log('\n토큰: 0 (저장한 답)');
} else {
  const t = res.tokens;
  console.log(`\n토큰: 입력 ${t.input} (캐시 ${t.cached}) + 출력 ${t.output} = ${t.total} | API였다면 $${res.usd?.toFixed(5)} | ${MODEL}`);
  cache[key] = res;
  writeFileSync(cachePath, JSON.stringify(cache, null, 1));
  appendFileSync(here('log.jsonl'), JSON.stringify({ at: new Date().toISOString(), card: id, model: MODEL, note, answer, ...res }) + '\n');
}
