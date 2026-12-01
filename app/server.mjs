// 지식의 정원. 외부 패키지 없음.
// 실행: node app/server.mjs   →   http://127.0.0.1:4173
import { exec } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ai as realAi, cleanName, DEFAULTS } from './ai.mjs';
import { openStore, transaction } from './db.mjs';
import { moveBranch } from './move.mjs';
import { pieces } from './roots.mjs';
import { chars, fnv, fresh, KINDS, LIVE, lineKey, MODELS, ready, units, zonesOf } from './public/kinds.js';

const files = { '/': ['index.html', 'text/html'], '/board.js': ['board.js', 'text/javascript'], '/art.js': ['art.js', 'text/javascript'], '/kinds.js': ['kinds.js', 'text/javascript'], '/silva.css': ['silva.css', 'text/css'], '/paper-root.js': ['paper-root.js', 'text/javascript'], '/roots.js': ['roots.js', 'text/javascript'], '/roots.css': ['roots.css', 'text/css'], '/forest.js': ['forest.js', 'text/javascript'], '/forest.css': ['forest.css', 'text/css'], '/world.js': ['world.js', 'text/javascript'], '/world.css': ['world.css', 'text/css'] };
// 약한 잎일수록 앞. 썰이 여러 기록을 쓰면 가장 약한 잎을 붙인다.
const LEAF_ORDER = ['withered', 'new', 'yellow', 'fresh'];
// 저절로 오는 호출의 간격(ms)과 하루 한도. 구독 사용량을 지키는 값이라 한곳에 둔다.
const LIMITS = { taleGap: 300000, sortGap: 600000, failPause: 300000,
  perDay: { 썰: 12, 잉그리스: 8, 확인: 150 }, dayTokens: 200000 };
const TODAY = "substr(at, 1, 10) = date('now', 'localtime')";

const fail = (status, message) => Object.assign(new Error(message), { status });

function text(value, label, max = 200) {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v || v.length > max) throw fail(400, `${label}을(를) 1~${max}자로 적어주세요`);
  return v;
}

const insert = (db, sql, ...values) => Number(db.prepare(sql).run(...values).lastInsertRowid);

function gardenId(db, name) {
  db.prepare('INSERT OR IGNORE INTO gardens (name) VALUES (?)').run(name);
  return db.prepare('SELECT id FROM gardens WHERE name = ?').get(name).id;
}

// 그 정원의 목록에 있는 구역만 저장한다. NULL = 그 밖.
// AI 는 지시문의 설명까지 붙여 답하기도 한다: "생명과학(의학 포함)".
const zoneIn = (garden, zone) => {
  const name = String(zone ?? '').replace(/\s*\(.*\)$/, '');
  return name !== '그 밖' && zonesOf(garden).some((z) => z.name === name) ? name : null;
};

function newSprout(db, { garden, words, topic = null, origin = null, zone = null }) {
  const sproutId = insert(db, 'INSERT INTO sprouts (garden_id, first_words, name, topic, origin_id, zone) VALUES (?, ?, ?, ?, ?, ?)', gardenId(db, garden), words, words, topic, origin, zone);
  const branchId = insert(db, 'INSERT INTO branches (sprout_id, name) VALUES (?, ?)', sproutId, words);
  return { sproutId, branchId };
}

function findBranch(db, id) {
  const branch = db.prepare('SELECT b.*, s.name AS sprout, s.garden_id FROM branches b JOIN sprouts s ON s.id = b.sprout_id WHERE b.id = ?').get(Number(id) || 0);
  if (!branch) throw fail(404, '가지를 찾지 못했어요');
  return branch;
}

const addRung = (db, branchId, { q, hint = '', choices = [], other = '', explain = null }) =>
  insert(db, 'INSERT INTO rungs (branch_id, question, hint, choices, other, explain) VALUES (?, ?, ?, ?, ?, ?)', branchId, q, hint, JSON.stringify(choices), other, explain);

const RETELL = '방금 설명을 내 말로 다시 설명해 보시겠어요? 용어를 꼭 쓰지 않아도 괜찮아요.';

// 심을 때 받은 첫 질문과 오해 목록. 이미 있으면 덮지 않는다. transaction 안에서만 부른다.
function prime(db, sproutId, trunkId, { first, myths }) {
  if (myths?.length) db.prepare('UPDATE sprouts SET ladder = ? WHERE id = ? AND ladder IS NULL').run(JSON.stringify({ myths, know: [], unsure: [] }), sproutId);
  if (first && !db.prepare('SELECT 1 FROM rungs WHERE branch_id = ?').get(trunkId)) addRung(db, trunkId, first);
}

// 새싹의 오해 목록과 요약 쪽지.
const digestOf = (json) => ({ myths: [], know: [], unsure: [], ...JSON.parse(json || '{}') });

const recordsOf = (db, sproutId) => db.prepare('SELECT * FROM records WHERE sprout_id = ? ORDER BY id').all(sproutId);

// 썰에는 아직 안 쓴 기록을 5개까지만 보낸다. 토큰이 줄고 같은 이야기가 덜 겹친다.
function freshRecords(db, sproutId) {
  const used = new Set(db.prepare('SELECT t.record_ids FROM tales t JOIN branches b ON b.id = t.branch_id WHERE b.sprout_id = ? AND t.record_ids IS NOT NULL').all(sproutId)
    .flatMap((t) => JSON.parse(t.record_ids)));
  const all = recordsOf(db, sproutId);
  const unused = all.filter((r) => !used.has(r.id));
  // 거의 다 썼으면 써 본 것으로 채운다.
  return [...unused, ...all.filter((r) => used.has(r.id)).slice(0, Math.max(0, 2 - unused.length))].slice(0, 5);
}

function markSeen(db, branchId, agent, list) {
  const add = db.prepare('INSERT OR IGNORE INTO live_seen VALUES (?, ?, ?)');
  for (const u of list) add.run(branchId, agent, u.key);
}

const seenOf = (db, branchId, agent) => new Set(db.prepare('SELECT hash FROM live_seen WHERE branch_id = ? AND agent = ?').all(branchId, agent).map((r) => r.hash));

// 처음 한 번: 이미 있는 노트는 모두 본 글로 표시한다. 예전 노트에는 자동 호출이 가지 않는다.
function seedSeen(db) {
  if (db.prepare("SELECT 1 FROM settings WHERE key = 'live_seeded'").get()) return;
  transaction(db, () => {
    for (const b of db.prepare("SELECT id, note FROM branches WHERE note != ''").all()) {
      markSeen(db, b.id, 'margin', units(b.note));
      markSeen(db, b.id, 'tale', units(b.note));
    }
    db.exec("UPDATE branches SET sorted = rev WHERE parent_id IS NOT NULL; INSERT INTO settings VALUES ('live_seeded', '1')");
  });
}

function createRoutes(db, ai, state, { now, limits }) {
  const log = (sproutId, who, calls, auto = false) => {
    for (const c of calls) db.prepare("INSERT INTO calls (sprout_id, who, model, tokens, at, auto) VALUES (?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now', 'localtime'), ?)").run(sproutId, who, c.model, c.tokens, auto ? 1 : 0);
  };

  // AI 실패는 이유를 알려주고 아무것도 바꾸지 않는다. 쓴 토큰은 남기고, 저절로 오는 호출은 한동안 쉰다.
  const call = async (name, sproutId, work, { who = name, auto = false } = {}) => {
    let result;
    try {
      result = await work();
    } catch (e) {
      console.error(e.message);
      state.failAt = now();
      if (!state.closed) log(sproutId, who, e.calls || [], auto);
      throw fail(502, `${name}가 지금은 답하지 못해요. 잠시 뒤 다시 눌러주세요 (사용 한도일 수 있어요)`);
    }
    if (!state.closed) log(sproutId, who, result.calls, auto);
    return result.data;
  };

  const setting = (key) => db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value;
  const autoOn = () => setting('auto') !== '0';
  // 목록 밖의 모델 이름은 claude 에 넘기지 않는다.
  const modelOf = (role) => (MODELS.includes(setting(`model:${role}`)) ? setting(`model:${role}`) : DEFAULTS[role]);
  const capped = (who) => db.prepare(`SELECT COUNT(*) AS n FROM calls WHERE auto = 1 AND who = ? AND ${TODAY}`).get(who).n >= limits.perDay[who]
    || db.prepare(`SELECT COALESCE(SUM(tokens), 0) AS n FROM calls WHERE auto = 1 AND who != '확인' AND ${TODAY}`).get().n >= limits.dayTokens;
  // 그 시각에서 gap 이 지나기까지 남은 ms.
  const left = (at, gap) => (at === undefined ? 0 : Math.max(0, at + gap - now()));
  const busyWith = (prefix) => [...state.busy].some((key) => key.startsWith(prefix));

  // 같은 가지의 같은 요청이 겹치면 AI를 두 번 부르지 않는다.
  const once = async (key, work) => {
    if (state.busy.has(key)) throw fail(409, '이미 하는 중이에요');
    state.busy.add(key);
    try { return await work(); } finally { state.busy.delete(key); }
  };

  // 수집은 뒤에서 하나씩 한다.
  const startGather = (sproutId) => {
    const sprout = db.prepare('SELECT * FROM sprouts WHERE id = ?').get(sproutId);
    if (!sprout) throw fail(404, '새싹을 찾지 못했어요');
    if (['planting', 'running', 'done'].includes(sprout.gather)) return;
    // 같은 주제를 이미 모았으면 다시 찾지 않고 가져온다 (AI 호출 0).
    const twin = sprout.topic && db.prepare("SELECT id FROM sprouts WHERE id != ? AND gather = 'done' AND lower(topic) = lower(?) ORDER BY id LIMIT 1").get(sproutId, sprout.topic);
    if (twin) {
      transaction(db, () => {
        db.prepare('INSERT INTO records (sprout_id, claim, leaf, sources, name) SELECT ?, claim, leaf, sources, name FROM records WHERE sprout_id = ? ORDER BY id').run(sproutId, twin.id);
        db.prepare("UPDATE sprouts SET gather = 'done' WHERE id = ?").run(sproutId);
      });
      return;
    }
    db.prepare("UPDATE sprouts SET gather = 'running' WHERE id = ?").run(sproutId);
    state.queue = state.queue.then(async () => {
      if (state.closed) return;
      let result = { data: [], calls: [] };
      try {
        let { topic } = db.prepare('SELECT topic FROM sprouts WHERE id = ?').get(sproutId);
        if (!topic) {
          const planted = await ai.plant(sprout.first_words, modelOf('akashic'));
          log(sproutId, '아카식 레코드', planted.calls);
          topic = planted.data.topic || sprout.first_words;
          transaction(db, () => {
            db.prepare('UPDATE sprouts SET topic = ? WHERE id = ?').run(topic, sproutId);
            prime(db, sproutId, db.prepare('SELECT id FROM branches WHERE sprout_id = ? AND parent_id IS NULL').get(sproutId).id, planted.data);
          });
        }
        result = await ai.gather(topic, modelOf('akashic'));
      } catch (e) {
        console.error(`수집 실패: ${e.message}`);
      }
      if (state.closed) return;
      transaction(db, () => {
        log(sproutId, '아카식 레코드', result.calls);
        for (const r of result.data) db.prepare('INSERT INTO records (sprout_id, claim, leaf, sources, name) VALUES (?, ?, ?, ?, ?)').run(sproutId, r.claim, r.leaf, JSON.stringify(r.sources), r.name || null);
        db.prepare('UPDATE sprouts SET gather = ? WHERE id = ?').run(result.data.length ? 'done' : 'failed', sproutId);
      });
    }).catch((e) => console.error(e));
  };

  // 한 번의 호출로 정원, 구역, 찾을 주제, 첫 질문을 받는다. 수집 줄 뒤에 서지 않는다.
  const finishPlanting = async ({ sproutId, branchId }, words, chosen) => {
    const startedIn = db.prepare('SELECT garden_id FROM sprouts WHERE id = ?').get(sproutId).garden_id;
    let data;
    try {
      data = await call('아카식 레코드', sproutId, () => ai.plant(words, modelOf('akashic')));
    } catch (e) {
      if (!state.closed) db.prepare("UPDATE sprouts SET gather = 'failed' WHERE id = ?").run(sproutId);
      throw e;
    }
    if (state.closed) return;
    transaction(db, () => {
      const now = db.prepare('SELECT garden_id, zone FROM sprouts WHERE id = ?').get(sproutId);
      // AI 는 고정 목록에서만 고른다. 구역은 심는 정원이 AI 가 고른 정원일 때만 쓴다.
      const garden = chosen || (KINDS.some((k) => k.name === data.garden) ? data.garden : '그 밖');
      // 기다리는 동안 내가 옮겼으면 그대로 둔다.
      if (now.garden_id === startedIn && now.zone === null) {
        db.prepare('UPDATE sprouts SET garden_id = ?, zone = ? WHERE id = ?').run(gardenId(db, garden), garden === data.garden ? zoneIn(garden, data.zone) : null, sproutId);
        db.exec('DELETE FROM gardens WHERE id NOT IN (SELECT garden_id FROM sprouts)');
      }
      db.prepare("UPDATE sprouts SET topic = ?, gather = '' WHERE id = ?").run(data.topic ?? null, sproutId);
      prime(db, sproutId, branchId, data);
    });
    startGather(sproutId);
  };

  // 대화는 꼬리표·메모 하나에 묶인다. 사용자가 누른 것이라 스위치·간격·한도와 상관없다.
  const talk = (room, who) => async (body) => {
    const branch = findBranch(db, body.branchId);
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    const lines = branch.note.split('\n');
    let tale = null;
    let line = '';
    if (body.taleId != null) {
      tale = db.prepare("SELECT * FROM tales WHERE id = ? AND branch_id = ? AND status = 'new' AND anchor IS NOT NULL").get(Number(body.taleId) || 0, branch.id);
      if (!tale) throw fail(404, '이미 처리한 질문이에요');
    } else if (room === 'teacher' && typeof body.line === 'string' && body.line.length <= 2000 && lineKey(body.line)
      && lines.some((l) => lineKey(l) === lineKey(body.line))) {
      line = body.line.trim();
      tale = db.prepare("SELECT * FROM tales WHERE branch_id = ? AND status = 'new' AND kind = 'help'").all(branch.id).find((t) => lineKey(t.anchor) === lineKey(line)) || null;
    } else throw fail(400, '물어볼 줄을 찾지 못했어요');
    if (room === 'student' && !message) throw fail(400, '답을 먼저 적어주세요');
    const anchor = tale?.anchor ?? line;
    return once(`talk:${branch.id}:${tale?.id ?? lineKey(line)}`, async () => {
      const at = Math.max(0, lines.findIndex((l) => lineKey(l).includes(lineKey(anchor))));
      const input = {
        sprout: branch.sprout, branch: branch.name, message, said: tale?.question || '', model: modelOf(room === 'teacher' ? 'minerva' : 'homunculus'),
        around: lines.slice(Math.max(0, at - 6), at + 7).join('\n').slice(0, 3000),
        history: tale ? db.prepare('SELECT who, room, text FROM messages WHERE tale_id = ? ORDER BY id DESC LIMIT 6').all(tale.id).reverse() : [],
        records: room === 'teacher' ? recordsOf(db, branch.sprout_id).slice(0, 8) : [],
      };
      const data = await call(who, branch.sprout_id, () => (room === 'teacher' ? ai.teach(input) : ai.student(input)));
      return transaction(db, () => {
        const taleId = tale?.id ?? insert(db, "INSERT INTO tales (branch_id, title, hook, more, question, closer, dest, garden, leaf, sources, record_ids, anchor, kind) VALUES (?, '', '', '', '', '', 'branch', '', NULL, '[]', '[]', ?, 'help')", branch.id, line);
        const add = db.prepare('INSERT INTO messages (branch_id, room, who, text, stuck, tale_id) VALUES (?, ?, ?, ?, ?, ?)');
        if (message) add.run(branch.id, room, 'me', message, null, taleId);
        add.run(branch.id, room, 'ai', room === 'teacher' ? data : data.reply, room === 'teacher' ? null : data.stuck || null, taleId);
        return { taleId };
      });
    });
  };

  // 썰: 이 가지에서 썰이 아직 안 본 문장만 보낸다. 저절로든 눌러서든 같은 길.
  const tellTales = async (branch, { auto = false, hold = null } = {}) => {
    const unseen = fresh(branch.note, seenOf(db, branch.id, 'tale'), hold);
    const sent = [];
    for (let i = unseen.length - 1, size = 0; i >= 0; i--) {
      const part = unseen[i].text.slice(0, LIVE.taleMax);
      size += part.length + 1;
      if (size > LIVE.taleMax && sent.length) break;
      sent.unshift(part);
    }
    const records = freshRecords(db, branch.sprout_id);
    const asked = db.prepare("SELECT t.question FROM tales t JOIN branches b ON b.id = t.branch_id WHERE b.sprout_id = ? AND t.kind IS NULL AND t.question != '' ORDER BY t.id DESC LIMIT 6").all(branch.sprout_id).map((t) => t.question);
    state.taleAt.set(branch.id, now());
    const data = await call('호문쿨루스', branch.sprout_id, () => ai.tales({ sprout: branch.sprout, branch: branch.name, note: sent.join('\n'), records, asked, model: modelOf('tale') }), { who: '썰', auto });
    if (state.closed) return;
    transaction(db, () => {
      markSeen(db, branch.id, 'tale', unseen);
      // 안 본 썰만 치운다. 꼬리표·메모는 그대로 둔다.
      db.prepare("UPDATE tales SET status = 'removed' WHERE branch_id = ? AND status = 'new' AND anchor IS NULL AND opened = 0").run(branch.id);
      for (const t of data.tales) {
        const used = t.records.map((n) => records[n - 1]);
        const leaf = LEAF_ORDER.find((l) => used.some((r) => r.leaf === l)) || null;
        const sources = [...new Set(used.flatMap((r) => JSON.parse(r.sources).map((s) => s.url)))];
        db.prepare('INSERT INTO tales (branch_id, title, hook, more, question, closer, dest, garden, leaf, sources, record_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(branch.id, t.title, t.hook, t.more, t.question, t.closer, t.dest, t.garden, leaf, JSON.stringify(sources), JSON.stringify(used.map((r) => r.id)));
      }
      db.prepare('UPDATE branches SET correction = NULL, tale_rev = ? WHERE id = ?').run(branch.rev, branch.id);
      if (data.rename && data.rename !== branch.sprout) db.prepare('UPDATE sprouts SET suggested = ? WHERE id = ?').run(data.rename, branch.sprout_id);
    });
  };

  // 새 글이 충분히 쌓였으면 뒤에서 썰을 하나씩 받는다.
  const startTale = (branchId, hold, min = LIVE.taleChars) => {
    const key = `tale:${branchId}`;
    if (!autoOn() || state.busy.has(key) || chars(fresh(findBranch(db, branchId).note, seenOf(db, branchId, 'tale'), hold)) < min) return false;
    if (db.prepare("SELECT 1 FROM tales WHERE branch_id = ? AND status = 'new' AND anchor IS NULL AND opened = 0").get(branchId)) return false;
    if (left(state.taleAt.get(branchId), limits.taleGap) || left(state.failAt, limits.failPause) || capped('썰')) return false;
    state.busy.add(key);
    state.side = state.side.then(async () => {
      try {
        // 줄을 서는 동안 껐거나, 한도에 닿았거나, 다른 호출이 실패했을 수 있다.
        if (!state.closed && autoOn() && !capped('썰') && !left(state.failAt, limits.failPause)) await tellTales(findBranch(db, branchId), { auto: true, hold });
      } catch (e) {
        if (!e.status) console.error(e);
      } finally {
        state.busy.delete(key);
      }
    });
    return true;
  };

  return {
    // 아카식 레코드의 기록(records)은 내보내지 않는다.
    'GET /api/state': () => ({
      gardens: db.prepare('SELECT * FROM gardens ORDER BY id').all(),
      // 오해 목록에는 정답이 있어 내보내지 않는다. 요약 쪽지만.
      sprouts: db.prepare('SELECT s.*, (SELECT COALESCE(SUM(tokens), 0) FROM calls c WHERE c.sprout_id = s.id) AS tokens FROM sprouts s ORDER BY id').all()
        .map(({ ladder, ...s }) => {
          const { know, unsure } = digestOf(ladder);
          return { ...s, digest: { know, unsure } };
        }),
      rungs: db.prepare("SELECT * FROM rungs WHERE status IN ('open', 'answered') ORDER BY id").all().map((r) => ({ ...r, choices: JSON.parse(r.choices) })),
      branches: db.prepare('SELECT * FROM branches ORDER BY id').all(),
      tales: db.prepare("SELECT * FROM tales WHERE status = 'new' ORDER BY id").all().map((t) => ({ ...t, sources: JSON.parse(t.sources) })),
      messages: db.prepare('SELECT * FROM messages ORDER BY id').all(),
      settings: { auto: autoOn(), models: Object.fromEntries(Object.keys(DEFAULTS).map((role) => [role, modelOf(role)])) },
      today: {
        tokens: db.prepare(`SELECT COALESCE(SUM(tokens), 0) AS n FROM calls WHERE ${TODAY}`).get().n,
        capped: capped('썰'),
        last: db.prepare(`SELECT who, tokens FROM calls WHERE ${TODAY} ORDER BY id DESC LIMIT 1`).get() || null,
      },
      proposals: db.prepare("SELECT * FROM proposals WHERE status = 'new' ORDER BY id").all(),
      working: [...state.busy],
      // 기록 중에서는 내가 탐구해 뿌리가 된 것만 나간다.
      roots: pieces(db),
      pictures: db.prepare('SELECT id, branch_id, kind, caption FROM pictures ORDER BY id').all(),
      rootNames: db.prepare('SELECT key, name FROM root_groups').all(),
    }),

    // 뿌리 화면의 이름: 이름 없는 조각과 새로 몰린 묶음만 한 번에 짓는다. 조각의 글과 내 말은 건드리지 않는다.
    // 쓸 수 없는 이름은 '' 로 남겨, 화면을 열 때마다 다시 부르지 않는다.
    'POST /api/root-names': async ({ sets }) => {
      const all = pieces(db);
      const known = new Set(all.map((p) => p.id));
      const valid = (s) => Array.isArray(s) && s.length >= 2 && s.length <= 40 && new Set(s).size === s.length && s.every((id) => Number.isInteger(id) && known.has(id));
      if (!Array.isArray(sets) || sets.length > 30 || !sets.every(valid)) throw fail(400, '잘못된 요청이에요');
      const stored = db.prepare('SELECT 1 FROM root_groups WHERE key = ?');
      const groups = [...new Map(sets.map((s) => [...s].sort((a, b) => a - b)).map((s) => [s.join(','), s]))].filter(([key]) => !stored.get(key));
      const unnamed = all.filter((p) => p.name === null).slice(0, 60);
      if (!unnamed.length && !groups.length) return {};
      return once('root-names', async () => {
        const wanted = new Set([...unnamed.map((p) => p.id), ...groups.flatMap(([, s]) => s)]);
        const input = { model: modelOf('akashic'), pieces: all.filter((p) => wanted.has(p.id)).map((p) => ({ n: p.id, claim: p.claim, name: p.name || '' })), sets: groups.map(([, s]) => s) };
        const data = await call('뿌리', null, async () => {
          const result = await ai.rootNames(input);
          const names = unnamed.map((p) => cleanName(result.data?.names?.[p.id], 12) || '');
          const merged = groups.map((_, i) => cleanName(result.data?.groups?.[i], 12) || '');
          if (![...names, ...merged].some(Boolean)) throw new Error('이름을 읽지 못했어요');
          return { data: { names, merged }, calls: result.calls };
        });
        transaction(db, () => {
          unnamed.forEach((p, i) => db.prepare('UPDATE records SET name = ? WHERE id = ? AND name IS NULL').run(data.names[i], p.id));
          groups.forEach(([key], i) => db.prepare('INSERT OR IGNORE INTO root_groups VALUES (?, ?)').run(key, data.merged[i]));
        });
        return {};
      });
    },

    // 브라우저가 줄여 보낸 JPEG(사진)나 PNG(그림)만 받는다. 말이 아니라 바이트를 확인한다.
    'POST /api/picture': (body) => transaction(db, () => {
      const branch = findBranch(db, body.branchId);
      const bad = () => fail(400, '사진을 읽지 못했어요');
      const match = typeof body.dataUrl === 'string' && body.dataUrl.match(/^data:(image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+=*)$/);
      if (!match || !['photo', 'drawing'].includes(body.kind)) throw bad();
      const [, mime, base64] = match;
      const data = Buffer.from(base64, 'base64');
      const magic = mime === 'image/png' ? [0x89, 0x50, 0x4e, 0x47] : [0xff, 0xd8, 0xff];
      if (data.length > 720_000 || !magic.every((byte, i) => data[i] === byte)) throw bad();
      const caption = typeof body.caption === 'string' ? body.caption.trim().slice(0, 200) : '';
      const id = insert(db, 'INSERT INTO pictures (branch_id, kind, mime, data, caption) VALUES (?, ?, ?, ?, ?)', branch.id, body.kind, mime, data, caption);
      db.prepare("INSERT OR IGNORE INTO tended_days VALUES (date('now', 'localtime'))").run();
      return { id };
    }),

    'DELETE /api/picture': ({ id }) => {
      if (!Number.isInteger(id)) throw fail(400, '잘못된 요청이에요');
      if (!db.prepare('DELETE FROM pictures WHERE id = ?').run(id).changes) throw fail(404, '사진을 찾지 못했어요');
      return {};
    },

    'PUT /api/root': (body) => transaction(db, () => {
      const { id, rev, note } = body;
      if (!Number.isInteger(id) || !Number.isInteger(rev) || typeof note !== 'string') throw fail(400, '잘못된 요청이에요');
      const piece = pieces(db).find((p) => p.id === id);
      if (!piece) throw fail(404, '뿌리 조각을 찾지 못했어요');
      if (piece.rev !== rev) throw fail(409, '다른 창에서 이 글이 바뀌었어요');
      db.prepare("INSERT INTO root_notes (record_id, note, rev, at) VALUES (?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now', 'localtime')) ON CONFLICT (record_id) DO UPDATE SET note = excluded.note, rev = excluded.rev, at = excluded.at").run(id, note, rev + 1);
      if (note.trim()) db.prepare("INSERT OR IGNORE INTO tended_days VALUES (date('now', 'localtime'))").run();
      return { rev: rev + 1 };
    }),

    // 마무리해도 가지는 계속 가꿀 수 있다.
    'PUT /api/finish': (body) => {
      const r = db.prepare('UPDATE sprouts SET finished = 1 WHERE id = ?').run(Number(body.sproutId) || 0);
      if (!r.changes) throw fail(404, '새싹을 찾지 못했어요');
      return {};
    },

    // 정원을 비워두면 AI가 고른다. 새싹은 바로 만들어 보여주고, AI 는 뒤에서 채운다.
    'POST /api/sprouts': (body) => {
      const words = text(body.words, '씨앗');
      const chosen = typeof body.garden === 'string' && body.garden.trim() ? text(body.garden, '정원 이름') : null;
      const made = transaction(db, () => {
        const sprout = newSprout(db, { garden: chosen || '그 밖', words });
        db.prepare("UPDATE sprouts SET gather = 'planting' WHERE id = ?").run(sprout.sproutId);
        return sprout;
      });
      ai.warmLadder?.(modelOf('minerva')); // 곧 첫 대답이 온다
      state.planting = Promise.all([state.planting, finishPlanting(made, words, chosen).catch((e) => console.error(e.message))]);
      return { sproutId: made.sproutId };
    },

    'POST /api/gather': (body) => {
      startGather(Number(body.sproutId) || 0);
      return {};
    },

    'PUT /api/garden': (body) => transaction(db, () => {
      const name = text(body.garden, '정원 이름');
      const zone = zoneIn(name, body.zone);
      const r = db.prepare('UPDATE sprouts SET garden_id = ?, zone = ? WHERE id = ?').run(gardenId(db, name), zone, Number(body.sproutId) || 0);
      if (!r.changes) throw fail(404, '새싹을 찾지 못했어요');
      db.exec('DELETE FROM gardens WHERE id NOT IN (SELECT garden_id FROM sprouts)');
      return {};
    }),

    'POST /api/branches': (body) => {
      const name = text(body.name, '가지 이름');
      const parent = findBranch(db, body.parentId);
      const kind = body.kind === '어긋난' ? '어긋난' : '가지';
      return { id: insert(db, 'INSERT INTO branches (sprout_id, parent_id, name, kind) VALUES (?, ?, ?, ?)', parent.sprout_id, parent.id, name, kind) };
    },

    // 어긋난 가지는 내 말로 적은 뒤에 내가 합친다.
    'PUT /api/merge': (body) => {
      const branch = findBranch(db, body.branchId);
      if (!branch.note.trim()) throw fail(400, '내 말로 먼저 적어주세요');
      db.prepare("UPDATE branches SET kind = '가지' WHERE id = ?").run(branch.id);
      return {};
    },

    // rev 가 다르면 다른 창에서 바뀐 것이므로 덮어쓰지 않는다.
    'PUT /api/note': (body) => transaction(db, () => {
      const { id, rev, note } = body;
      if (!Number.isInteger(id) || !Number.isInteger(rev) || typeof note !== 'string') throw fail(400, '잘못된 요청이에요');
      const r = db.prepare('UPDATE branches SET note = ?, rev = rev + 1 WHERE id = ? AND rev = ?').run(note, id, rev);
      if (!r.changes) throw fail(409, '다른 창에서 이 노트가 바뀌었어요');
      if (note.trim()) db.prepare("INSERT OR IGNORE INTO tended_days VALUES (date('now', 'localtime'))").run();
      return { rev: rev + 1 };
    }),

    // 판에서 옮긴 카드의 자리. rev 는 노트의 것이므로 건드리지 않는다.
    'PUT /api/place': ({ id, x, y }) => {
      if (!Number.isInteger(id) || !Number.isFinite(x) || !Number.isFinite(y)) throw fail(400, '잘못된 요청이에요');
      const clip = (v) => Math.round(Math.min(20000, Math.max(0, v)));
      if (!db.prepare('UPDATE branches SET x = ?, y = ? WHERE id = ?').run(clip(x), clip(y), id).changes) throw fail(404, '가지를 찾지 못했어요');
      return {};
    },

    // 사다리: 사용자가 Enter 로 답할 때만 한 번. 스위치·간격·한도와 상관없다.
    // 대답 줄은 브라우저가 이미 노트에 저장했다. 서버는 노트를 쓰지 않는다.
    'POST /api/ladder': async (body) => {
      const branch = findBranch(db, body.branchId);
      if (body.rev !== branch.rev) throw fail(409, '다른 창에서 이 노트가 바뀌었어요');
      const key = typeof body.line === 'string' && body.line.length <= 500 ? lineKey(body.line) : '';
      const lineIn = (note) => note.split('\n').find((l) => lineKey(l) === key);
      if (!key || lineIn(branch.note) === undefined) throw fail(400, '노트에서 대답 줄을 찾지 못했어요');
      const redo = body.redo === true;
      const mine = db.prepare('SELECT * FROM rungs WHERE branch_id = ? ORDER BY id').all(branch.id);
      const open = mine.find((r) => r.status === 'open');
      const rung = body.rungId == null ? null : mine.find((r) => r.id === body.rungId);
      if (rung === undefined) throw fail(404, '질문을 찾지 못했어요');
      if (redo) {
        // 마지막 대답이고, 아직 이 가지에서 다음 질문을 받은 상태일 때만.
        if (!rung || rung !== mine.filter((r) => r.status === 'answered').at(-1) || !(open?.id > rung.id)) throw fail(409, '이제는 고쳐 말할 수 없는 대답이에요');
      } else if (rung ? rung.status !== 'open' : open) throw fail(409, '이미 답한 질문이에요');

      return once(`ladder:${branch.id}`, async () => {
        const all = db.prepare('SELECT r.question, r.status FROM rungs r JOIN branches b ON b.id = r.branch_id WHERE b.sprout_id = ? ORDER BY r.id').all(branch.sprout_id);
        const count = (list) => list.filter((r) => r.status === 'answered').length + (redo ? 0 : 1);
        const [n, total] = [count(mine), count(all)];
        const { myths, know, unsure } = digestOf(db.prepare('SELECT ladder FROM sprouts WHERE id = ?').get(branch.sprout_id).ladder);
        const retell = Boolean(rung?.explain); // 설명을 내 말로 옮긴 대답. 다음은 아껴 둔 생각해 볼 질문.
        const input = {
          sprout: branch.sprout, branch: branch.name, myths, know, unsure,
          asked: all.filter((r) => r.status !== 'dropped' && r.question).slice(-4).map((r) => r.question),
          question: retell ? `${rung.explain} ${rung.question}` : rung?.question || '', answer: body.line.replace(/\s+/g, ' ').trim(), heard: redo ? rung.heard : null,
          split: n >= 3 ? '꼭' : n === 2 ? '가능' : '없음',
          ask: autoOn() && total % 3 === 0 ? '한 개' : '없음',
          makeMyths: !myths.length,
          explain: !retell && total % 3 === 0, // 세 번 대답할 때마다 한 번 설명한다
          model: modelOf('minerva'),
        };
        const data = await call('미네르바', branch.sprout_id, () => ai.ladder(input), { who: '사다리' });
        if (state.closed) return {};
        const target = transaction(db, () => {
          // 답이 오는 사이에 지운 줄에는 꼬리표를 달지 않는다. 가지가 옮겨졌을 수 있어 다시 읽는다.
          const here = findBranch(db, branch.id);
          const anchor = lineIn(here.note)?.trim();
          const tag = (words, kind) => insert(db, "INSERT INTO tales (branch_id, title, hook, more, question, closer, dest, garden, leaf, sources, record_ids, anchor, kind) VALUES (?, '', '', '', ?, '', 'branch', '', NULL, '[]', '[]', ?, ?)", here.id, words, anchor, kind);
          if (redo && rung.memo_id) db.prepare("UPDATE tales SET status = 'removed' WHERE id = ?").run(rung.memo_id);
          // 앞서 받은 다음 질문은 버린다.
          db.prepare("UPDATE rungs SET status = 'dropped' WHERE branch_id = ? AND status = 'open' AND id != ?").run(here.id, rung?.id ?? 0);
          const id = rung?.id ?? addRung(db, here.id, { q: '' });
          const memo = data.fix && anchor ? tag(data.fix, 'memo') : null;
          db.prepare("UPDATE rungs SET status = 'answered', answer = ?, heard = ?, fix = ?, memo_id = ?, at = strftime('%Y-%m-%d %H:%M:%f', 'now', 'localtime') WHERE id = ?")
            .run(input.answer, data.heard, data.fix, memo, id);
          if (input.ask !== '없음' && data.ask && anchor) tag(data.ask, null);

          const now = digestOf(db.prepare('SELECT ladder FROM sprouts WHERE id = ?').get(here.sprout_id).ladder);
          const gone = new Set(data.cleared.map((i) => unsure[i - 1]));
          const add = (list, word, keep) => (word ? [...list.filter((x) => x !== word), word].slice(-keep) : list);
          db.prepare('UPDATE sprouts SET ladder = ? WHERE id = ?').run(JSON.stringify({
            myths: input.makeMyths && data.myths.length ? data.myths : now.myths,
            know: add(now.know, data.got, 6),
            unsure: add(now.unsure.filter((x) => !gone.has(x)), data.mixed, 4),
          }), here.sprout_id);

          // 설명과 되말하기는 한 자리에서 이어지게 가지를 나누지 않는다.
          const explained = input.explain && data.explain && data.think;
          const next = retell ? { q: rung.other } : explained ? { q: RETELL, other: data.think, explain: data.explain } : data.next;
          // 2칸째에는 AI 가 갈래를 말하면, 3칸째부터는 반드시 새 가지.
          const grows = !retell && !explained && (input.split === '꼭' || (input.split === '가능' && data.branch));
          const to = grows ? insert(db, 'INSERT INTO branches (sprout_id, parent_id, name) VALUES (?, ?, ?)', here.sprout_id, here.id, data.branch || data.next.q.slice(0, 60)) : here.id;
          addRung(db, to, next);
          return to;
        });
        const tale = autoOn() && total >= 4 && total % 4 === 0 && startTale(branch.id, null, 40);
        return { branchId: target, ...(tale && { tale: 'started' }) };
      });
    },

    // 건너뛰기: 미리 받은 다른 질문. AI 를 부르지 않는다.
    'POST /api/rung': ({ id, action }) => transaction(db, () => {
      if (action !== 'skip') throw fail(400, '할 수 없는 요청이에요');
      const rung = db.prepare('SELECT * FROM rungs WHERE id = ?').get(Number(id) || 0);
      if (rung?.status !== 'open' || state.busy.has(`ladder:${rung.branch_id}`)) throw fail(409, '이미 답한 질문이에요');
      db.prepare("UPDATE rungs SET status = 'skipped' WHERE id = ?").run(rung.id);
      if (rung.other) addRung(db, rung.branch_id, { q: rung.other });
      return {};
    }),

    // 여백: 눌러서 부를 때만. 새 문장만 보내고, 질문과 바로잡기를 한 번에 받는다.
    'POST /api/live': async (body) => {
      if (body.manual !== true) return { skipped: 'off' };
      const branch = findBranch(db, body.branchId);
      if (body.rev !== branch.rev) throw fail(409, '다른 창에서 이 노트가 바뀌었어요');
      const hold = typeof body.hold === 'string' && /^[0-9a-f]{8}$/.test(body.hold) ? body.hold : null;
      const unseen = fresh(branch.note, seenOf(db, branch.id, 'margin'), hold);
      if (!ready(unseen)) return { skipped: 'small' };
      const key = `live:${branch.id}`;
      if (state.busy.has(key)) throw fail(409, '이미 하는 중이에요');
      // 실패 뒤의 쉼은 지킨다.
      const retryIn = left(state.failAt, limits.failPause);
      if (retryIn) return { skipped: 'cooldown', retryIn };
      return once(key, async () => {
        const sent = [];
        let size = 0;
        for (const u of unseen.slice(-LIVE.maxUnits)) {
          const part = u.text.slice(0, LIVE.maxChars);
          if (sent.length && size + part.length > LIVE.maxChars) break;
          sent.push(part);
          size += part.length;
        }
        const asked = db.prepare('SELECT t.question FROM tales t JOIN branches b ON b.id = t.branch_id WHERE b.sprout_id = ? AND t.kind IS NULL AND t.anchor IS NOT NULL ORDER BY t.id DESC LIMIT 6').all(branch.sprout_id).map((t) => t.question);
        const data = await call('여백 도우미', branch.sprout_id, () => ai.margin({ sprout: branch.sprout, branch: branch.name, asked, sentences: sent, model: modelOf('minerva') }), { who: '여백' });
        if (state.closed) return {};
        transaction(db, () => {
          // 보내지 않은 앞쪽 문장도 본 것으로 둔다. 큰 붙여넣기가 여러 번 불리지 않는다.
          markSeen(db, branch.id, 'margin', unseen);
          // 답이 오는 사이에 고쳐 쓴 줄에는 달지 않는다.
          const lines = findBranch(db, branch.id).note.split('\n');
          const add = db.prepare("INSERT INTO tales (branch_id, title, hook, more, question, closer, dest, garden, leaf, sources, record_ids, anchor, kind) VALUES (?, '', '', '', ?, '', 'branch', '', NULL, '[]', '[]', ?, ?)");
          for (const [list, field, kind] of [[data.asks, 'q', null], [data.fixes, 'fix', 'memo']]) {
            for (const item of list) {
              const wanted = lineKey(item.line);
              const line = wanted && lines.find((l) => lineKey(l).includes(wanted));
              if (line) add.run(branch.id, item[field], line.trim(), kind);
            }
          }
        });
        return {};
      });
    },

    // 한 줄을 쓰고 Enter 를 치면: 그 줄만 확인해 미네르바의 지적이나 호문쿨루스의 질문을 단다.
    'POST /api/check': async (body) => {
      if (!autoOn()) return { skipped: 'off' };
      const branch = findBranch(db, body.branchId);
      const key = typeof body.line === 'string' && body.line.length <= 500 ? lineKey(body.line) : '';
      if (key.length < 8) return { skipped: 'small' };
      const lines = branch.note.split('\n');
      const at = lines.findIndex((l) => lineKey(l) === key);
      if (at < 0) throw fail(400, '노트에서 그 줄을 찾지 못했어요');
      const seen = { key: fnv(key) };
      if (seenOf(db, branch.id, 'check').has(seen.key)) return { skipped: 'seen' };
      if (left(state.failAt, limits.failPause)) return { skipped: 'cooldown' };
      if (db.prepare(`SELECT COUNT(*) AS n FROM calls WHERE who = '확인' AND ${TODAY}`).get().n >= limits.perDay.확인) return { skipped: 'cap' };
      return once(`check:${branch.id}:${seen.key}`, async () => {
        const input = { sprout: branch.sprout, branch: branch.name, line: key, around: lines.slice(Math.max(0, at - 6), at).join('\n').slice(-1500), today: db.prepare("SELECT date('now', 'localtime') AS d").get().d };
        const data = await call('미네르바', branch.sprout_id, () => ai.check(input), { who: '확인', auto: true });
        if (state.closed) return {};
        transaction(db, () => {
          markSeen(db, branch.id, 'check', [seen]);
          // 답이 오는 사이에 고쳐 쓴 줄에는 달지 않는다.
          const here = findBranch(db, branch.id);
          const anchor = here.note.split('\n').find((l) => lineKey(l) === key)?.trim();
          const words = data.fix || data.ask;
          if (!anchor || !words) return;
          db.prepare("INSERT INTO tales (branch_id, title, hook, more, question, closer, dest, garden, leaf, sources, record_ids, anchor, kind) VALUES (?, '', '', '', ?, '', 'branch', '', NULL, ?, '[]', ?, ?)")
            .run(here.id, words, JSON.stringify(data.source ? [data.source] : []), anchor, data.fix ? 'memo' : null);
        });
        return {};
      });
    },

    // 눌러서 받는 썰: 빈 노트의 첫 이야기, 자동을 껐을 때의 부르기.
    'POST /api/tales': async (body) => {
      const branch = findBranch(db, body.branchId);
      const waiting = db.prepare("SELECT 1 FROM tales WHERE branch_id = ? AND status = 'new' AND anchor IS NULL").get(branch.id);
      // 노트가 그대로이고 아직 안 본 썰이 있으면 부르지 않는다.
      if (waiting && branch.tale_rev === branch.rev) return { reused: true };
      return once(`tale:${branch.id}`, async () => {
        await tellTales(branch);
        return {};
      });
    },

    // 잉그리스: 새싹을 떠날 때, 새 가지를 모아서 한 번.
    'POST /api/sort': async (body) => {
      if (!autoOn()) return { skipped: 'off' };
      const sproutId = Number(body.sproutId) || 0;
      const sprout = db.prepare('SELECT s.*, g.name AS garden FROM sprouts s JOIN gardens g ON g.id = s.garden_id WHERE s.id = ?').get(sproutId);
      if (!sprout) throw fail(404, '새싹을 찾지 못했어요');
      const all = db.prepare('SELECT * FROM branches WHERE sprout_id = ? ORDER BY id').all(sproutId);
      const news = all.filter((b) => b.parent_id && b.sorted === null && b.note.trim().length >= 60).slice(0, 8);
      if (!news.length) return { skipped: 'none' };
      if (busyWith('sort:') || left(state.sortAt.get(sproutId), limits.sortGap) || left(state.failAt, limits.failPause)) return { skipped: 'cooldown' };
      if (capped('잉그리스')) return { skipped: 'cap' };
      return once(`sort:${sproutId}`, async () => {
        const others = db.prepare('SELECT s.id, s.name, s.zone, g.name AS garden FROM sprouts s JOIN gardens g ON g.id = s.garden_id WHERE s.id != ? ORDER BY s.id LIMIT 80').all(sproutId);
        const trunk = all.find((b) => !b.parent_id);
        const where = (s) => `(${s.garden} › ${s.zone || '그 밖'})`;
        const prompt = [
          `지금 나무: ${sprout.name} ${where(sprout)}, 큰 가지: ${all.filter((b) => b.parent_id === trunk?.id).slice(0, 12).map((b) => b.name).join(', ')}`,
          '새 가지:', ...news.map((b) => `[b=${b.id}] ${b.name}: ${b.note.trim().slice(0, 160).replace(/\s+/g, ' ')}`),
          '다른 나무:', ...others.map((s) => `${s.id}. ${s.name} ${where(s)}`),
        ].join('\n');
        state.sortAt.set(sproutId, now());
        const data = await call('잉그리스', sproutId, () => ai.sort({ prompt, model: modelOf('ingress') }), { auto: true });
        if (state.closed) return {};
        transaction(db, () => {
          for (const b of news) db.prepare('UPDATE branches SET sorted = ? WHERE id = ?').run(b.rev, b.id);
          const ids = new Set(news.map((b) => b.id));
          const exists = db.prepare('SELECT 1 FROM sprouts WHERE id = ?');
          const moves = (Array.isArray(data.moves) ? data.moves : []).flatMap((m) => {
            if (!ids.has(m?.b)) return [];
            const why = typeof m.why === 'string' ? m.why.trim().slice(0, 60) : '';
            if (m.to !== 0) return Number.isInteger(m.to) && m.to !== sproutId && exists.get(m.to) ? [{ b: m.b, to: m.to, why }] : [];
            const seed = cleanName(m.seed, 40);
            const garden = KINDS.some((k) => k.name === m.garden) ? m.garden : '그 밖';
            return seed ? [{ b: m.b, to: null, seed, garden, zone: zoneIn(garden, m.zone), why }] : [];
          });
          const chosen = new Set(moves.map((m) => m.b));
          const parentOf = new Map(all.map((b) => [b.id, b.parent_id]));
          const under = (id) => {
            for (let p = parentOf.get(id); p; p = parentOf.get(p)) if (chosen.has(p)) return true;
            return false;
          };
          // 한 가지에는 평생 한 번만 제안한다 (branch_id UNIQUE = 거절의 기억).
          for (const m of moves.filter((x) => !under(x.b))) {
            db.prepare('INSERT OR IGNORE INTO proposals (branch_id, from_sprout, to_sprout, seed, garden, zone, why) VALUES (?, ?, ?, ?, ?, ?, ?)')
              .run(m.b, sproutId, m.to, m.seed ?? null, m.garden ?? null, m.zone ?? null, m.why);
          }
        });
        return {};
      });
    },

    'POST /api/proposal': ({ id, action }) => {
      if (!['accept', 'refuse'].includes(action)) throw fail(400, '할 수 없는 요청이에요');
      const proposal = db.prepare('SELECT * FROM proposals WHERE id = ?').get(Number(id) || 0);
      if (!proposal) throw fail(404, '쪽지를 찾지 못했어요');
      if (proposal.status !== 'new') throw fail(409, '이미 처리한 쪽지예요');
      const set = (status) => db.prepare('UPDATE proposals SET status = ? WHERE id = ?').run(status, proposal.id);
      if (action === 'refuse') {
        set('refused');
        return {};
      }
      const branch = findBranch(db, proposal.branch_id);
      if (branch.sprout_id !== proposal.from_sprout || !branch.parent_id) {
        set('stale');
        throw fail(409, '그 사이에 가지가 바뀌었어요');
      }
      const moved = transaction(db, () => {
        const target = proposal.to_sprout ? { sproutId: proposal.to_sprout }
          : { seed: proposal.seed, gardenId: gardenId(db, proposal.garden), zone: proposal.zone };
        const result = moveBranch(db, branch.id, target);
        set('accepted');
        return result;
      });
      // 씨앗을 심으면 수집한다.
      if (moved.planted) startGather(moved.sproutId);
      return { sproutId: moved.sproutId, branchId: moved.branchId };
    },

    'PUT /api/settings': ({ auto, models }) => {
      const bad = () => fail(400, '잘못된 설정이에요');
      if (auto !== undefined && typeof auto !== 'boolean') throw bad();
      if (models !== undefined && (!models || typeof models !== 'object' || Array.isArray(models)
        || !Object.entries(models).every(([role, model]) => Object.hasOwn(DEFAULTS, role) && MODELS.includes(model)))) throw bad();
      const put = db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value');
      transaction(db, () => {
        if (auto !== undefined) put.run('auto', auto ? '1' : '0');
        for (const [role, model] of Object.entries(models || {})) put.run(`model:${role}`, model);
      });
      return {};
    },

    'POST /api/tale': (body) => transaction(db, () => {
      const tale = db.prepare("SELECT * FROM tales WHERE id = ? AND status = 'new'").get(Number(body.id) || 0);
      if (!tale) throw fail(404, '이미 처리한 질문이에요');
      const set = (sql, ...values) => db.prepare(`UPDATE tales SET ${sql} WHERE id = ?`).run(...values, tale.id);
      if (body.action === 'open') set('opened = 1');
      else if (body.action === 'remove') set("status = 'removed'");
      else if (body.action === 'closer' && tale.closer) set("question = closer, closer = ''");
      else if (body.action === 'grow') {
        const from = findBranch(db, tale.branch_id);
        set("status = 'grown'");
        if (tale.dest === 'branch') {
          const id = insert(db, 'INSERT INTO branches (sprout_id, parent_id, name) VALUES (?, ?, ?)', from.sprout_id, from.id, tale.question);
          return { sproutId: from.sprout_id, branchId: id };
        }
        const here = db.prepare('SELECT name FROM gardens WHERE id = ?').get(from.garden_id).name;
        return newSprout(db, { garden: tale.dest === 'other' && tale.garden ? tale.garden : here, words: tale.question, origin: from.sprout_id });
      } else throw fail(400, '할 수 없는 요청이에요');
      return {};
    }),

    // 권한 이름은 내가 받아들일 때만 바뀐다. 처음 남긴 말은 지우지 않는다.
    'PUT /api/name': (body) => {
      const id = Number(body.sproutId) || 0;
      const sql = body.accept ? 'UPDATE sprouts SET name = suggested, suggested = NULL WHERE id = ? AND suggested IS NOT NULL' : 'UPDATE sprouts SET suggested = NULL WHERE id = ?';
      db.prepare(sql).run(id);
      return {};
    },

    'POST /api/teacher': talk('teacher', '미네르바'),
    'POST /api/student': talk('student', '호문쿨루스'),
  };
}

async function readJson(req) {
  // JSON 만 받으면 다른 웹사이트가 몰래 보내는 요청을 브라우저가 막아준다.
  if (!req.headers['content-type']?.startsWith('application/json')) throw fail(415, 'JSON 만 받아요');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw fail(413, '노트가 너무 길어요');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {};
  } catch {
    throw fail(400, '잘못된 요청이에요');
  }
}

export function createApp(file, ai = realAi, opts = {}) {
  const db = openStore(file);
  seedSeen(db);
  // 간격과 실패 시각은 메모리에만 둔다. 하루 한도는 DB 의 calls 로 센다.
  const state = { busy: new Set(), queue: Promise.resolve(), side: Promise.resolve(), planting: Promise.resolve(), closed: false,
    taleAt: new Map(), sortAt: new Map(), failAt: undefined };
  const limits = { ...LIMITS, ...opts.limits, perDay: { ...LIMITS.perDay, ...opts.limits?.perDay } };
  const routes = createRoutes(db, ai, state, { now: opts.now || Date.now, limits });
  const server = createServer(async (req, res) => {
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, { 'content-type': type.startsWith('image/') ? type : `${type}; charset=utf-8`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    try {
      // 다른 도메인 이름으로 내 컴퓨터에 접근하는 것을 막는다.
      const { port } = server.address();
      if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) throw fail(403, '허용하지 않는 주소예요');
      const path = req.url.split('?')[0];
      if (req.method === 'GET' && Object.hasOwn(files, path)) {
        const [name, type] = files[path];
        return send(200, readFileSync(new URL(`public/${name}`, import.meta.url)), type);
      }
      if (req.method === 'GET' && path === '/api/picture') {
        const id = new URL(req.url, 'http://local').searchParams.get('id');
        const picture = /^\d{1,15}$/.test(id) && db.prepare('SELECT mime, data FROM pictures WHERE id = ?').get(Number(id));
        if (!picture) throw fail(404, '사진을 찾지 못했어요');
        return send(200, picture.data, picture.mime);
      }
      const route = routes[`${req.method} ${path}`];
      if (!route) throw fail(404, '없는 주소예요');
      send(200, await route(req.method === 'GET' ? {} : await readJson(req)));
    } catch (e) {
      if (!e.status) console.error(e);
      send(e.status || 500, { error: e.status ? e.message : '저장하지 못했어요' });
    }
  });
  server.on('close', () => { state.closed = true; db.close(); });
  // 심기가 끝나야 수집이 줄을 서므로 심기를 먼저 기다린다.
  server.idle = async () => {
    await state.planting;
    await Promise.all([state.queue, state.side]);
  };
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4173;
  createApp(process.env.GARDEN_DB || fileURLToPath(new URL('data/garden.db', import.meta.url)))
    .listen(port, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${port}`;
      console.log(`Silva: ${url}\n이 창을 닫으면 앱이 꺼져요.`);
      // start.cmd 로 실행하면 서버가 준비된 뒤 브라우저를 연다 (Windows).
      if (process.argv.includes('--open')) exec(`start "" ${url}`);
    });
}
