// 잉그리스의 제안을 받아들였을 때 가지를 옮긴다. transaction 안에서만 부른다.
import { matchLegacy, pieces } from './roots.mjs';

const refuse = () => Object.assign(new Error('옮기면 뿌리 조각이 사라져서 옮기지 않았어요'), { status: 409 });
const notesOf = (db) => JSON.stringify(db.prepare('SELECT record_id, note, rev FROM root_notes ORDER BY record_id').all());

// target: { sproutId } 또는 새 씨앗 { seed, gardenId, zone }
export function moveBranch(db, branchId, target) {
  const before = pieces(db).map((p) => p.id);
  const notes = notesOf(db);
  const from = db.prepare('SELECT sprout_id FROM branches WHERE id = ?').get(branchId).sprout_id;
  const ids = db.prepare('WITH RECURSIVE t(id) AS (SELECT ? UNION ALL SELECT b.id FROM branches b JOIN t ON b.parent_id = t.id) SELECT id FROM t').all(branchId).map((r) => r.id);
  const moving = new Set(ids);

  // 기록 번호가 없는 예전 썰은 옮긴 뒤에도 같은 조각을 가리키도록 번호를 고정한다.
  const records = db.prepare('SELECT * FROM records WHERE sprout_id = ?').all(from).map((r) => ({ ...r, sources: JSON.parse(r.sources) }));
  const tales = db.prepare('SELECT t.*, b.sprout_id FROM tales t JOIN branches b ON b.id = t.branch_id WHERE b.sprout_id = ?').all(from)
    .map((t) => ({ ...t, used: t.record_ids ? JSON.parse(t.record_ids) : matchLegacy(records, t) }));
  for (const t of tales) {
    if (moving.has(t.branch_id) && !t.record_ids) db.prepare('UPDATE tales SET record_ids = ? WHERE id = ?').run(JSON.stringify(t.used), t.id);
  }

  let sproutId = target.sproutId;
  let parent = null;
  if (sproutId) parent = db.prepare('SELECT id FROM branches WHERE sprout_id = ? AND parent_id IS NULL').get(sproutId).id;
  else {
    sproutId = Number(db.prepare('INSERT INTO sprouts (garden_id, first_words, name, zone, origin_id) VALUES (?, ?, ?, ?, ?)')
      .run(target.gardenId, target.seed, target.seed, target.zone, from).lastInsertRowid);
  }
  const place = db.prepare('UPDATE branches SET sprout_id = ?, x = NULL, y = NULL WHERE id = ?');
  for (const id of ids) place.run(sproutId, id);
  db.prepare('UPDATE branches SET parent_id = ? WHERE id = ?').run(parent, branchId);

  // 옮기는 가지만 탐구한 기록은 따라간다. 다른 가지도 쓰는 기록은 원래 나무에 남는다.
  const stays = new Set(tales.filter((t) => !moving.has(t.branch_id)).flatMap((t) => t.used));
  const follow = db.prepare('UPDATE records SET sprout_id = ? WHERE id = ? AND sprout_id = ?');
  for (const t of tales) {
    if (moving.has(t.branch_id) && (t.opened || t.status === 'grown')) for (const id of t.used) if (!stays.has(id)) follow.run(sproutId, id, from);
  }

  const after = new Set(pieces(db).map((p) => p.id));
  if (before.some((id) => !after.has(id)) || notesOf(db) !== notes) throw refuse();
  // 함께 옮긴 아래 가지에 남은 쪽지는 낡은 것이 된다.
  const stale = db.prepare("UPDATE proposals SET status = 'stale' WHERE branch_id = ? AND status = 'new'");
  for (const id of ids) if (id !== branchId) stale.run(id);
  return { sproutId, branchId, planted: !target.sproutId };
}
