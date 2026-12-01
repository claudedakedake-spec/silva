// SQLite 파일 하나. 예전 파일은 백업한 뒤 열을 더한다(지우거나 바꾸지 않는다).
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const ADDED = {
  sprouts: { zone: 'TEXT', topic: 'TEXT', gather: "TEXT NOT NULL DEFAULT ''", suggested: 'TEXT', origin_id: 'INTEGER', finished: 'INTEGER NOT NULL DEFAULT 0',
    ladder: 'TEXT' }, // JSON {myths, know, unsure}: 오해 목록과 요약 쪽지
  branches: { kind: "TEXT NOT NULL DEFAULT '가지'", correction: 'TEXT', tale_rev: 'INTEGER NOT NULL DEFAULT -1', x: 'REAL', y: 'REAL', sorted: 'INTEGER' },
  // kind: NULL 썰·질문 꼬리표, 'memo' 미네르바 메모, 'help' 막힘 대화
  tales: { record_ids: 'TEXT', anchor: 'TEXT', kind: 'TEXT' },
  messages: { tale_id: 'INTEGER' },
  calls: { at: 'TEXT', auto: 'INTEGER NOT NULL DEFAULT 0' },
  records: { name: 'TEXT' },
  root_notes: { at: 'TEXT' },
  // 이 칸의 질문과 함께 보여 주는 미네르바의 설명. other 에는 그다음 생각해 볼 질문.
  rungs: { explain: 'TEXT' },
};
const TABLES = ['gardens', 'sprouts', 'branches', 'tended_days', 'records', 'tales', 'messages', 'calls', 'root_notes', 'pictures', 'root_groups', 'live_seen', 'proposals', 'settings', 'rungs'];

export function openStore(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  const columnsOf = (table) => new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
  // 표를 만들거나 열을 더하기 전에, 새싹이 있는 예전 파일은 백업한다. 이전 백업은 덮어쓰지 않는다.
  const had = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name));
  const old = TABLES.some((t) => !had.has(t)) || Object.entries(ADDED).some(([t, columns]) => Object.keys(columns).some((name) => !columnsOf(t).has(name)));
  if (old && file !== ':memory:' && had.has('sprouts') && db.prepare('SELECT 1 FROM sprouts LIMIT 1').get()) copyFileSync(file, `${file}.${Date.now()}.backup`);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS gardens (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS sprouts (id INTEGER PRIMARY KEY, garden_id INTEGER NOT NULL REFERENCES gardens, first_words TEXT NOT NULL, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS branches (id INTEGER PRIMARY KEY, sprout_id INTEGER NOT NULL REFERENCES sprouts, parent_id INTEGER REFERENCES branches,
      name TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', rev INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tended_days (day TEXT PRIMARY KEY);
    -- 아카식 레코드의 기록. 화면에 그대로 내보내지 않는다.
    CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY, sprout_id INTEGER NOT NULL REFERENCES sprouts, claim TEXT NOT NULL, leaf TEXT NOT NULL, sources TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tales (id INTEGER PRIMARY KEY, branch_id INTEGER NOT NULL REFERENCES branches, title TEXT NOT NULL, hook TEXT NOT NULL, more TEXT NOT NULL,
      question TEXT NOT NULL, closer TEXT NOT NULL, dest TEXT NOT NULL, garden TEXT NOT NULL, leaf TEXT, sources TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new', opened INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, branch_id INTEGER NOT NULL REFERENCES branches, room TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL, stuck TEXT);
    CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY, sprout_id INTEGER, who TEXT NOT NULL, model TEXT NOT NULL, tokens INTEGER NOT NULL);
    -- 뿌리 조각에 내가 적은 말. 조각 자체는 records 에서 나온다.
    CREATE TABLE IF NOT EXISTS root_notes (record_id INTEGER PRIMARY KEY REFERENCES records, note TEXT NOT NULL, rev INTEGER NOT NULL);
    -- 노트에 붙인 사진과 그림. AI 에는 보내지 않는다.
    CREATE TABLE IF NOT EXISTS pictures (id INTEGER PRIMARY KEY, branch_id INTEGER NOT NULL REFERENCES branches, kind TEXT NOT NULL,
      mime TEXT NOT NULL, data BLOB NOT NULL, caption TEXT NOT NULL DEFAULT '');
    -- 뿌리 그림에서 겹친 이름을 묶은 이름. key 는 조각 id 를 오름차순으로 이은 것.
    CREATE TABLE IF NOT EXISTS root_groups (key TEXT PRIMARY KEY, name TEXT NOT NULL);
    -- 역할마다 이미 본 문장(hash). 같은 글은 다시 보내지 않는다.
    CREATE TABLE IF NOT EXISTS live_seen (branch_id INTEGER NOT NULL REFERENCES branches, agent TEXT NOT NULL, hash TEXT NOT NULL,
      PRIMARY KEY (branch_id, agent, hash)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS proposals (id INTEGER PRIMARY KEY, branch_id INTEGER NOT NULL UNIQUE REFERENCES branches,
      from_sprout INTEGER NOT NULL, to_sprout INTEGER, seed TEXT, garden TEXT, zone TEXT, why TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new');
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    -- 사다리의 칸. status: open(지금 질문) | answered | skipped | dropped("그 말이 아니야"로 버린 질문). 한 가지에 open 은 많아야 하나.
    CREATE TABLE IF NOT EXISTS rungs (id INTEGER PRIMARY KEY, branch_id INTEGER NOT NULL REFERENCES branches,
      question TEXT NOT NULL, hint TEXT NOT NULL DEFAULT '', choices TEXT NOT NULL DEFAULT '[]', other TEXT NOT NULL DEFAULT '',
      answer TEXT, heard TEXT, fix TEXT, memo_id INTEGER, status TEXT NOT NULL DEFAULT 'open', at TEXT);
  `);
  const missing = Object.entries(ADDED).flatMap(([table, columns]) => {
    const have = columnsOf(table);
    return Object.entries(columns).filter(([name]) => !have.has(name)).map(([name, type]) => `ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  });
  for (const sql of missing) db.exec(sql);
  // 모으는 도중에 꺼졌던 것은 다시 시도할 수 있게 한다.
  db.exec("UPDATE sprouts SET gather = 'failed' WHERE gather IN ('planting', 'running')");
  return db;
}

export function transaction(db, work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
