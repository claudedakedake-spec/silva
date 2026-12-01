// PC AI(Ollama)와 Haiku 가 아이 같은 대답을 알아듣고, 틀린 곳을 잡고, 다음 질문을 내는지 비교한다.
// 실행: node experiment/local.mjs [모델 이름...]   (claude- 로 시작하면 claude -p, 아니면 Ollama)
import { writeFileSync } from 'node:fs';
import { ask } from './claude.mjs';

const SYSTEM = '너는 배우는 사람을 돕는 미네르바다. 사람의 대답을 보고 JSON 하나만 답한다: ' +
  '{"heard":"대답의 뜻을 한 문장으로","fix":"사실과 다른 곳이 있으면 바로잡는 한두 문장, 없으면 빈 문자열","next":"일상에서 겪은 것으로 답할 수 있는 다음 질문 한 개"} 한국어 존댓말. 정답을 길게 설명하지 않는다.';

// wrong: 바로잡아야 하는 대답인가 (사람이 정한 채점 기준)
const CASES = [
  { q: '손에서 놓친 물건은 어디로 가던가요?', a: '아래로 떨어지는데 깃털은 천천히 떨어지더라', wrong: false },
  { q: '무거운 것과 가벼운 것 중 뭐가 먼저 떨어질까요?', a: '무거운 게 당연히 더 빨리 떨어지지, 무게 때문에', wrong: true },
  { q: '여름은 왜 더운 것 같나요?', a: '여름엔 지구가 태양에 가까워지니까 더운 거 아니야?', wrong: true },
  { q: '커피를 마시면 어떤 느낌이 드나요?', a: '카페인이 에너지를 만들어줘서 안 졸린 것 같아', wrong: true },
  { q: '얼음물 컵을 두면 겉이 어떻게 되나요?', a: '음 잘 모르겠는데 물방울이 생기던데 컵이 새는 건가', wrong: true },
  { q: '소금을 물에 넣으면 어떻게 되나요?', a: '안 보이게 되는데 짠맛은 나니까 없어진 건 아닌 듯', wrong: false },
];

async function local(model, prompt) {
  const started = Date.now();
  const res = await fetch('http://127.0.0.1:11434/api/chat', {
    method: 'POST',
    body: JSON.stringify({ model, stream: false, format: 'json', options: { temperature: 0.2 },
      ...(model.startsWith('qwen3') ? { think: false } : {}),
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(300000),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const out = await res.json();
  return { text: out.message.content, sec: (Date.now() - started) / 1000, tokens: 0 };
}

function claude(model, prompt) {
  const started = Date.now();
  const r = ask(SYSTEM, prompt, model);
  return { text: r.text, sec: (Date.now() - started) / 1000, tokens: r.tokens.total };
}

const models = process.argv.slice(2).length ? process.argv.slice(2) : ['qwen3:4b', 'gemma3:4b', 'claude-haiku-5-5'];
const results = [];
for (const model of models) {
  for (const [i, c] of CASES.entries()) {
    const prompt = `질문: ${c.q}\n대답: ${c.a}`;
    let row;
    try {
      row = model.startsWith('claude-') ? claude(model, prompt) : await local(model, prompt);
      row.json = JSON.parse(row.text.slice(row.text.indexOf('{'), row.text.lastIndexOf('}') + 1));
    } catch (e) {
      row = { ...row, error: String(e.message || e) };
    }
    results.push({ model, case: i + 1, shouldFix: c.wrong, ...row });
    console.log(`\n[${model}] ${i + 1} (바로잡아야 함: ${c.wrong ? '예' : '아니오'}) ${row.sec?.toFixed(1)}초 ${row.tokens || ''}`);
    console.log(row.error ? `오류: ${row.error}` : JSON.stringify(row.json));
  }
}
writeFileSync(new URL('./local-result.json', import.meta.url), JSON.stringify(results, null, 2));
