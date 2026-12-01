// 질문 사다리 한 번의 토큰과 시간을 줄이는 실험. 앱 코드는 그대로 두고 지시문을 여기서만 바꿔 본다.
// A 지금 / B 오해 목록 안 받기 / C B+빈 칸 빼기 / D C 를 켜 둔 claude 하나에 이어 보내기 / E C 를 미리 켜 둔 claude 에 한 번씩
// 실행: node experiment/trim.mjs   (Haiku 25번)
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { ladderInput, parseLadder, PROMPTS } from '../app/ai.mjs';

const MODEL = 'claude-haiku-5-5';
const swap = (text, from, to) => {
  if (!from.test(text)) throw new Error(`바꿀 곳이 없어요: ${from}`);
  return text.replace(from, to);
};
const B = swap(swap(PROMPTS.LADDER, /\nmyths: .*\n/, '\n'), /,"myths":\[\{"wrong":"","right":""\}\]/, '');
const C = swap(B, /\nJSON만: /, '\n값이 없는 칸(fix, got, mixed, cleared, branch, ask)은 키째 뺀다. 줄바꿈 없는 JSON만: ');

const coffee = [{ wrong: '카페인이 에너지를 만든다', right: '졸음 신호를 잠시 막는다' }, { wrong: '커피는 탈수를 일으킨다', right: '보통 양은 수분이 된다' }, { wrong: '진한 맛일수록 카페인이 많다', right: '맛과 양은 다르다' }];
const fall = [{ wrong: '무거울수록 빨리 떨어진다', right: '공기가 없으면 같이 떨어진다' }, { wrong: '우주에는 중력이 없다', right: '우주정거장에도 중력이 있다' }, { wrong: '중력은 지구에만 있다', right: '질량이 있으면 당긴다' }];
// fix: 바로잡아야 하는 대답인가
const CASES = [
  { sprout: '커피는 왜 잠을 깨울까', myths: coffee, question: '커피를 마시면 몸이 어떻게 느껴지나요?', answer: '카페인이 에너지를 만들어줘서 안 졸린 것 같아', fix: true },
  { sprout: '커피는 왜 잠을 깨울까', myths: coffee, question: '오후에 커피를 마신 날 밤은 어땠나요?', answer: '잠이 늦게 오더라', fix: false },
  { sprout: '사과는 왜 떨어질까', myths: fall, question: '종이와 동전을 놓으면 뭐가 먼저 닿던가요?', answer: '무거운 게 당연히 더 빨리 떨어지지', fix: true },
  { sprout: '사과는 왜 떨어질까', myths: fall, question: '구긴 종이와 편 종이는 어땠나요?', answer: '구긴 게 빨리 떨어졌어. 공기 때문인가', fix: false },
  { sprout: '컵에는 왜 물방울이 맺힐까', myths: [], question: '얼음물 컵을 두면 겉이 어떻게 되나요?', answer: '물방울이 생기던데 컵이 새는 건가', fix: true },
];
const inputs = CASES.map((c) => ladderInput({ ...c, branch: c.sprout, know: [], unsure: [], asked: [], heard: '', split: '없음', ask: '없음', makeMyths: false }));
const lean = (text) => text.replace(' / 오해 목록: 있음', '');

function start(system, stream) {
  const env = { ...process.env };
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDECODE']) delete env[k];
  const args = ['-p', '--model', MODEL, '--effort', 'low', '--system-prompt', system, '--tools', '', '--strict-mcp-config',
    '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence',
    '--output-format', stream ? 'stream-json' : 'json', ...(stream ? ['--input-format', 'stream-json', '--verbose'] : [])];
  const child = spawn('claude', args, { env, cwd: tmpdir(), timeout: 600000 });
  let buffer = '';
  const waiting = [];
  child.stdout.setEncoding('utf8').on('data', (d) => {
    buffer += d;
    if (!stream) return;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line);
      if (event.type === 'result') waiting.shift()?.resolve(event);
    }
  });
  child.stderr.resume();
  child.on('close', (code) => {
    if (!stream) {
      try { waiting.shift()?.resolve(JSON.parse(buffer)); } catch { waiting.shift()?.reject(new Error(`claude 종료 코드 ${code}`)); }
    } else for (const w of waiting.splice(0)) w.reject(new Error(`claude 종료 코드 ${code}`));
  });
  return {
    send(text) {
      const started = Date.now();
      const done = new Promise((resolve, reject) => waiting.push({ resolve, reject }));
      if (stream) child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`);
      else child.stdin.end(text);
      return done.then((out) => ({ out, sec: (Date.now() - started) / 1000 }));
    },
    end: () => child.stdin.end(),
  };
}

const rows = [];
function record(variant, i, { out, sec }) {
  if (out.is_error) throw new Error(out.result);
  const u = out.usage;
  const input = u.input_tokens + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  let reply = null;
  try { reply = parseLadder(out.result); } catch { /* 형식 실패로 센다 */ }
  const row = { variant, case: i + 1, input, cached: u.cache_read_input_tokens || 0, output: u.output_tokens, total: input + u.output_tokens, sec, usd: out.total_cost_usd, shouldFix: CASES[i].fix, reply, raw: out.result };
  rows.push(row);
  console.log(`${variant}${i + 1} 입력 ${input} (캐시 ${row.cached}) 출력 ${u.output_tokens} 합 ${row.total} ${sec.toFixed(1)}초 ${reply ? `바로잡기 ${reply.fix ? '함' : '안 함'}(${CASES[i].fix ? '해야 함' : '안 해야 함'})` : '형식 실패'}`);
}

const only = process.argv[2];
if (!only) for (const [variant, system, make] of [['A', PROMPTS.LADDER, (t) => t], ['B', B, lean], ['C', C, lean]]) {
  for (const [i, text] of inputs.entries()) record(variant, i, await start(system, false).send(make(text)));
}
if (!only) {
const kept = start(C, true);
for (const [i, text] of inputs.entries()) record('D', i, await kept.send(lean(text)));
kept.end();
}
for (const [i, text] of inputs.entries()) {
  const warm = start(C, true);
  await sleep(5000); // 사용자가 답을 치는 동안 미리 켜 둔 상황
  record(only || 'E', i, await warm.send(lean(text)));
  warm.end();
}

const mean = (list, key) => list.reduce((s, r) => s + r[key], 0) / list.length;
console.log('\n방식 | 입력 | 출력 | 합 | 초 | 바로잡기 맞음 | 형식 성공');
for (const v of only || 'ABCDE') {
  const list = rows.filter((r) => r.variant === v);
  console.log(`${v} | ${Math.round(mean(list, 'input'))} | ${Math.round(mean(list, 'output'))} | ${Math.round(mean(list, 'total'))} | ${mean(list, 'sec').toFixed(1)} | ${list.filter((r) => r.reply && Boolean(r.reply.fix) === r.shouldFix).length}/5 | ${list.filter((r) => r.reply).length}/5`);
}
writeFileSync(new URL(only ? './trim-result-F.json' : './trim-result.json', import.meta.url), JSON.stringify(rows, null, 2));
