// 뿌리: 펼쳐본 썰의 바탕 기록을 시간 순서로 잇는다. AI 호출 0.
// "마무리하기"를 하면 아직 안 본 기록으로 빈 곳을 채운다.

const yearsIn = (text) => (text.match(/(?<!\d)(1\d{3}|20\d{2})(?!\d)/g) || []).map(Number);

// 세 자리 "N년"은 "300년 동안", "300년 전"처럼 길이를 말할 때가 있어 그때는 연도로 읽지 않는다.
const EARLY = /(?<![\d,.])(\d{3})\s*년(?!\s*(?:동안|간|여|넘|가까이|남짓|이상|이하|가량|정도|쯤|씩|만에|마다|째|뒤|전(?![쟁투])|후(?!반)|에 걸|의 (?:역사|세월)|이 (?:넘|지나|지난|걸|되도록)))/;

// 정렬용 시기. 기원전과 세 자리 연도도 읽는다. 연도가 없으면 세기의 가운데, 그것도 없으면 null.
export function when(claim, quotes = []) {
  for (const text of [claim, ...quotes]) {
    const before = text.match(/기원전\s*(\d{1,4})\s*년/);
    if (before) return { year: -before[1], label: `기원전 ${before[1]}년` };
    const year = yearsIn(text)[0];
    if (year) return { year, label: `${year}년` };
    const century = text.match(/(\d{1,2})\s*(?:세기|(?:st|nd|rd|th)[ -]centur)/);
    if (century) return { year: (century[1] - 1) * 100 + 50, label: `${century[1]}세기` };
    const early = text.match(EARLY);
    if (early) return { year: Number(early[1]), label: `${early[1]}년` };
  }
  return { year: null, label: '시기 미상' };
}

// 기록 번호를 저장하기 전의 썰은 이야기에 나온 연도나 세기로 짝을 찾는다.
export function matchLegacy(records, tale) {
  const story = `${tale.hook} ${tale.more}`;
  return records.filter((r) => {
    const { year, label } = when(r.claim, r.sources.map((s) => s.quote));
    return r.sprout_id === tale.sprout_id && year && story.includes(label);
  }).map((r) => r.id);
}

export function pieces(db) {
  const records = db.prepare('SELECT * FROM records ORDER BY id').all().map((r) => ({ ...r, sources: JSON.parse(r.sources) }));
  const seen = db.prepare("SELECT t.*, b.sprout_id FROM tales t JOIN branches b ON b.id = t.branch_id WHERE t.opened = 1 OR t.status = 'grown' ORDER BY t.id").all();
  // 기록 → 그 기록을 처음 펼친 썰의 가지
  const explored = new Map();
  const mark = (id, branchId) => { if (!explored.has(id)) explored.set(id, branchId); };
  for (const tale of seen) {
    for (const id of tale.record_ids ? JSON.parse(tale.record_ids) : matchLegacy(records, tale)) mark(id, tale.branch_id);
  }
  const finished = new Set(db.prepare('SELECT id FROM sprouts WHERE finished = 1').all().map((s) => s.id));
  const notes = new Map(db.prepare('SELECT * FROM root_notes').all().map((n) => [n.record_id, n]));
  const trunks = new Map(db.prepare('SELECT sprout_id, id FROM branches WHERE parent_id IS NULL').all().map((b) => [b.sprout_id, b.id]));
  return records
    .filter((r) => explored.has(r.id) || finished.has(r.sprout_id) || notes.has(r.id))
    .map((r) => ({
      id: r.id,
      sprout_id: r.sprout_id,
      branch_id: explored.get(r.id) ?? trunks.get(r.sprout_id),
      name: r.name,
      at: notes.get(r.id)?.at || null,
      ...when(r.claim, r.sources.map((s) => s.quote)),
      claim: r.claim,
      leaf: r.leaf,
      sources: [...new Set(r.sources.map((s) => s.url))],
      explored: explored.has(r.id),
      note: notes.get(r.id)?.note || '',
      rev: notes.get(r.id)?.rev || 0,
    }))
    .sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || a.id - b.id);
}
