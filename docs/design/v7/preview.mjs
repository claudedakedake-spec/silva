// v7 시안 미리보기: 예시 자료가 든 임시 앱에 사본(public/)의 화면을 입힌다.
// 내 노트(app/data/)는 열지 않고 AI 도 부르지 않는다. 창을 닫으면 임시 자료는 버려진다.
import { exec } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../../app/server.mjs';

const PORT = Number(process.env.PORT) || 4182;
const calls = [{ model: '예시', tokens: 0 }];
const record = (claim) => ({ claim, leaf: 'new', sources: [{ url: 'https://example.org/', quote: '예시' }] });
let rung = 0;
const ai = {
  plant: async (words) => ({ data: { garden: /커피|로마/.test(words) ? '역사' : '과학', topic: words, first: { q: '사과가 떨어지는 걸 본 적 있나요?', hint: '나무 아래 장면', choices: ['네', '아니요'], other: '공을 놓으면 어떻게 되던가요?' }, myths: [] }, calls }),
  ladder: async () => ({ data: { heard: '무거운 것이 먼저 떨어진다고 생각해요', fix: '', got: '', mixed: '', cleared: [], next: { q: `깃털과 망치를 달에서 놓으면 어떻게 될까요?${rung++ ? ` (${rung})` : ''}`, hint: '공기가 없는 곳', choices: ['같이 떨어져요', '망치가 먼저요'], other: '종이를 구겨서 놓으면요?' }, branch: '', ask: '', myths: [] }, calls }),
  gather: async () => ({ data: [record('1687년 뉴턴이 프린키피아를 펴냈다'), record('1589년 갈릴레이가 낙하 실험을 했다고 전한다'), record('1971년 아폴로 15호에서 망치와 깃털을 떨어뜨렸다')], calls }),
  tales: async () => ({ data: { tales: [
    { records: [1], title: '사과는 정말 머리에 떨어졌을까', hook: '뉴턴은 정원에서 떨어지는 사과를 보았다고 말했어요.', more: '머리에 맞았다는 이야기는 나중에 붙었어요.', question: '왜 이런 이야기가 붙었을까요?', closer: '', dest: 'branch', garden: '' },
    { records: [2], title: '탑에서 정말 공을 떨어뜨렸을까', hook: '이 장면은 제자가 쓴 전기에 나와요.', more: '실제로 했는지는 확실하지 않아요.', question: '실험 없이 어떻게 알았을까요?', closer: '', dest: 'branch', garden: '' },
  ], rename: '' }, calls }),
  margin: async ({ sentences }) => ({ data: { asks: sentences[0] ? [{ line: sentences[0], q: '왜 그럴까?' }] : [], fixes: [] }, calls }),
  sort: async () => ({ data: { moves: [] }, calls }),
  rootNames: async ({ pieces, sets }) => ({ data: { names: Object.fromEntries(pieces.map((p) => [p.n, ['낙하 실험', '만유인력', '달의 낙하'][p.n % 3]])), groups: sets.map(() => '근대 과학') }, calls }),
  check: async ({ line }) => ({ data: /리만/.test(line)
    ? { fix: '리만 가설은 아직 증명되지 않은 추측이에요. AI가 증명했다는 확인된 기록은 없어요.', source: 'https://example.org/riemann', ask: '' }
    : { fix: '', source: '', ask: /다 풀/.test(line) ? '정말 모든 소수 문제가 풀렸을까요?' : '' }, calls }),
  teach: async () => ({ data: '무게가 다르면 어떻게 될지 상상해 봐요.', calls }),
  student: async () => ({ data: { reply: '왜요?', stuck: '' }, calls }),
};

const server = createApp(join(mkdtempSync(join(tmpdir(), 'silva-preview-')), 'preview.db'), ai);

// 앱 앞에 한 겹: 시안이면 사본(public/)의 화면 파일을, 예전이면 앱의 것을 내준다. 단추로 바꾼다.
const [app] = server.listeners('request');
server.removeAllListeners('request');
const button = `<script type="module">
const old = document.cookie.includes('v7=off');
const b = document.createElement('button');
b.textContent = old ? '지금: 예전 (누르면 시안)' : '지금: 시안 (누르면 예전)';
b.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:999;padding:6px 14px;border:2px solid #222;border-radius:20px;background:#fff;color:#222;font:13px sans-serif;cursor:pointer';
b.onclick = () => { document.cookie = 'v7=' + (old ? 'on' : 'off') + ';path=/'; location.reload(); };
document.body.append(b);
</script>`;
const types = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf' };
const copy = (name) => readFileSync(new URL(`public/${name}`, import.meta.url));
server.on('request', (req, res) => {
  const path = req.url.split('?')[0];
  const old = /(^|; )v7=off/.test(req.headers.cookie || '');
  // 파일 이름은 허용한 모양만: 폴더 밖으로 나갈 수 없다.
  const [, name, kind] = path.match(/^\/((?:fonts\/)?[A-Za-z-]+(\.js|\.css|\.ttf))$/) || [];
  if (name && !old) {
    let body;
    try { body = copy(name); } catch { return app(req, res); }
    res.writeHead(200, { 'content-type': types[kind], 'cache-control': kind === '.ttf' ? 'max-age=3600' : 'no-store' });
    return res.end(body);
  }
  if (path === '/') {
    if (!old) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(String(copy('index.html'))
        // 판은 카드 크기를 재므로 글꼴이 온 뒤에 그린다.
        .replace('<script type="module">', () => `<script type="module">\nawait Promise.all(['Gowun Dodum', 'Gowun Batang'].map((n) => document.fonts.load(\`16px "\${n}"\`, '가'))).catch(() => {});`)
        .replace('</body>', () => `${button}</body>`));
    }
    const end = res.end.bind(res);
    res.end = (body) => end(String(body).replace('</body>', () => `${button}</body>`));
  }
  return app(req, res);
});

// 예시 자료는 앱의 API 로 넣는다.
async function seed(base) {
  const api = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    if (!res.ok) throw new Error(`${method} ${path} ${res.status}`);
    return res.json();
  };
  const state = () => api('GET', '/api/state');
  for (const words of ['사과는 왜 떨어질까', '달은 왜 안 떨어질까', '무지개는 왜 둥글까', '커피는 어떻게 퍼졌을까']) {
    await api('POST', '/api/sprouts', { words });
    await server.idle();
  }
  const trunk = (await state()).branches.find((b) => b.sprout_id === 1 && !b.parent_id).id;
  const gravity = (await api('POST', '/api/branches', { parentId: trunk, name: '중력' })).id;
  await api('POST', '/api/branches', { parentId: trunk, name: '공기 저항' });
  await api('POST', '/api/branches', { parentId: gravity, name: '질량과 무게' });
  await api('POST', '/api/branches', { parentId: gravity, name: '누가 처음 말했나', kind: '어긋난' });
  await api('PUT', '/api/note', { id: trunk, rev: 0, note: '나무에서 사과가 떨어지는 걸 봤다.\n무거운 게 먼저 떨어질 것 같았다.' });
  await api('PUT', '/api/note', { id: gravity, rev: 0, note: '지구가 끌어당긴다.\n  모든 물체가 서로 당긴다.\n무거운 게 먼저 떨어진다' });
  await api('POST', '/api/tales', { branchId: trunk });
  for (const tale of (await state()).tales) await api('POST', '/api/tale', { id: tale.id, action: 'open' });
  const [root] = (await state()).roots;
  if (root) await api('PUT', '/api/root', { id: root.id, rev: root.rev, note: '뉴턴은 사과를 보고 달도 같은 힘을 받는다고 생각했다' });
  const { rev } = (await state()).branches.find((b) => b.id === gravity);
  await api('POST', '/api/ladder', { branchId: gravity, rev, rungId: null, line: '무거운 게 먼저 떨어진다', redo: false });
  await api('POST', '/api/teacher', { branchId: gravity, line: '지구가 끌어당긴다.', message: '왜 당기는지 모르겠어' });
  await api('PUT', '/api/finish', { sproutId: 1 });
  // 한 줄 확인의 모양을 볼 수 있게 두 줄을 더 적는다.
  const now = (await state()).branches.find((b) => b.id === gravity);
  const extra = ['2019년에 AI가 리만 가설을 증명했다.', '그래서 소수 문제는 이제 다 풀렸다.'];
  await api('PUT', '/api/note', { id: gravity, rev: now.rev, note: `${now.note}\n${extra.join('\n')}` });
  for (const line of extra) await api('POST', '/api/check', { branchId: gravity, line });
  await server.idle();
}

server.listen(PORT, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${PORT}`;
  await seed(url);
  console.log(`시안 미리보기: ${url}\n예시 자료예요. 이 창을 닫으면 꺼져요.`);
  if (process.argv.includes('--open')) exec(`start "" ${url}`);
});
