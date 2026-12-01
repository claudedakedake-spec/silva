// 작업이 끝났다는 텔레그램 문자만 보낸다. 작업 내용은 보내지 않는다.
// 준비: 봇 토큰 한 줄을 <홈 폴더>/.optimus-telegram 에 저장하고, 텔레그램에서 그 봇에게 아무 말이나 보낸 뒤 실행.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// 토큰은 비밀이므로 프로젝트 밖에 둔다.
const file = join(homedir(), '.optimus-telegram');
if (!existsSync(file)) {
  console.error(`토큰 파일이 없어요: ${file}`);
  process.exit(1);
}
let [token, chat] = readFileSync(file, 'utf8').replace(/^﻿/, '').trim().split(/\s+/);

async function call(method, body) {
  // 오류 메시지에 토큰이 든 주소가 찍히지 않게 한다.
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(15000),
  }).catch(() => { throw new Error('텔레그램에 연결하지 못했어요'); });
  const data = await res.json();
  if (!data.ok) throw new Error(data.description);
  return data.result;
}

if (!chat) {
  // 처음 한 번만 대화방을 찾아 저장한다. 개인 대화만 받는다.
  const found = (await call('getUpdates')).map((u) => u.message?.chat).filter((c) => c?.type === 'private');
  const ids = [...new Set(found.map((c) => c.id))];
  if (ids.length !== 1) throw new Error(ids.length ? '봇에게 말한 사람이 여럿이에요. 토큰을 새로 만드세요' : '텔레그램에서 봇에게 먼저 아무 말이나 보내세요');
  chat = ids[0];
  writeFileSync(file, `${token}\n${chat}\n`);
}
await call('sendMessage', { chat_id: chat, text: '✅ 작업 완료' });
console.log('보냄');
