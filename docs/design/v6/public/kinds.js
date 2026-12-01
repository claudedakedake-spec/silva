// 정원(대주제)과 구역의 고정 목록. DOM 을 쓰지 않는다 (서버도 읽는다). 스펙 0절 표.
// q = 섬의 사분면(art.js QUAD와 같은 뜻), null = 아무 곳.
export const KINDS = [
  { name: '과학', scene: 'science', etc: 'oak', zones: [['생명과학', 'willow', 0], ['물리학', 'cherry', 1], ['지구과학', 'ginkgo', 2], ['화학', 'maple', 3]] },
  { name: '수학', scene: 'meadow', etc: 'oak', zones: [['수와 식', 'birch', 0], ['도형과 공간', 'beech', 1], ['변화', 'cherry', 2], ['확률과 통계', 'ginkgo', 3], ['논리', 'olive', null]] },
  { name: '역사', scene: 'history', etc: 'willow', zones: [['고대', 'olive', 0], ['중세', 'oak', 1], ['근대', 'beech', 2], ['현대', 'birch', 3]] },
  { name: '사회', scene: 'meadow', etc: 'oak', zones: [['경제', 'ginkgo', 0], ['정치와 법', 'beech', 1], ['심리', 'willow', 2], ['사회와 문화', 'cherry', 3]] },
  { name: '철학', scene: 'meadow', etc: 'oak', zones: [['존재와 인식', 'olive', 0], ['윤리', 'willow', 1], ['사상', 'beech', 2]] },
  { name: '예술', scene: 'meadow', etc: 'oak', zones: [['미술', 'cherry', 0], ['음악', 'birch', 1], ['문학', 'maple', 2], ['건축과 영상', 'ginkgo', 3]] },
  { name: '기술', scene: 'meadow', etc: 'oak', zones: [['컴퓨터', 'birch', 0], ['기계와 에너지', 'maple', 1], ['생활 기술', 'ginkgo', 2]] },
  { name: '그 밖', scene: 'meadow', etc: 'oak', zones: [] },
];

// 목록에 없는 예전 정원은 이름도 데이터도 그대로 두고 "그 밖"의 풀밭으로 보인다.
export const kindOf = (gardenName) => KINDS.find((k) => k.name === gardenName) || KINDS.at(-1);

export function zonesOf(gardenName) {
  const kind = kindOf(gardenName);
  return [...kind.zones.map(([name, species, q]) => ({ name, species, q })), { name: '그 밖', species: kind.etc, q: null }];
}

export const zoneOf = (gardenName, zone) => {
  const zones = zonesOf(gardenName);
  return zones.find((z) => z.name === zone) || zones.at(-1);
};

// 한 새싹의 가지 → growTree 의 nodes. 줄기는 나무 자체라 뺀다. 씨앗은 id 로만 만들어 이름을 바꿔도 모양이 같다.
export function nodesOf(branches) {
  const under = (parentId, path) => branches.filter((b) => b.parent_id === parentId).map((b) => {
    const mine = path ? `${path}/${b.id}` : String(b.id);
    return { title: b.name, path: mine, bent: b.kind === '어긋난', empty: !b.note.trim(), hidden: false, children: under(b.id, mine) };
  });
  const trunk = branches.find((b) => !b.parent_id);
  return trunk ? under(trunk.id, '') : [];
}

export const treeKey = (sprout) => `s${sprout.id}`;
export const LEAF_CLASS = { fresh: '', yellow: 'faded', withered: 'withered', new: 'curled' };
export const firstLine = (note) => note.trim().split('\n')[0];

// "1511년 · 1511년 메카에서"처럼 시기가 두 번 보이지 않게 한다.
export const told = (r) => (r.claim.startsWith(r.label) ? r.claim.slice(r.label.length).replace(/^에?\s+/, '') : r.claim);

// 이름을 짓기 전에만 쓰는 대체 이름: 첫 두 어절, 10자까지.
export function shortName(piece) {
  const two = told(piece).split(/\s+/).slice(0, 2).join(' ');
  return two.length > 10 ? `${two.slice(0, 9)}…` : two;
}

// 정원 순서: 목록 순, 목록 밖은 뒤에 id 순.
const rank = ({ id, name }) => {
  const i = KINDS.findIndex((k) => k.name === name);
  return i < 0 ? KINDS.length + id : i;
};

// 숲에 보이는 정원: 새싹이 있는 것만.
export const gardensOf = ({ gardens, sprouts }) => gardens.filter((g) => sprouts.some((s) => s.garden_id === g.id)).sort((a, b) => rank(a) - rank(b));

// 상태 → drawScene 의 정원. 나무의 씨앗(title)은 id 로만 만든다. 이름은 그림 문자열에 들어가지 않는다.
export function sceneOf(state, gardenName) {
  const { scene } = kindOf(gardenName);
  const garden = state.gardens.find((g) => g.name === gardenName);
  const here = state.sprouts.filter((s) => s.garden_id === garden?.id);
  const tree = (s) => ({ title: treeKey(s), id: s.id, name: s.name, origin: state.sprouts.find((x) => x.id === s.origin_id)?.name || '',
    order: s.id, nodes: nodesOf(state.branches.filter((b) => b.sprout_id === s.id)), much: false });
  return { id: scene, preset: scene, zones: zonesOf(gardenName).map((z) => ({ ...z, trees: here.filter((s) => zoneOf(gardenName, s.zone).name === z.name).map(tree) })) };
}

// 뿌리 그림의 갈래 줄 순서: 정원 → 구역 → 새싹 id.
function lanesOf({ gardens, sprouts }) {
  const key = (s) => {
    const garden = gardens.find((g) => g.id === s.garden_id);
    return [rank(garden), zonesOf(garden.name).findIndex((z) => z.name === zoneOf(garden.name, s.zone).name), s.id];
  };
  return sprouts.map((s) => [key(s), treeKey(s)]).sort(([a], [b]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(([, tree]) => tree);
}

// 상태 → growPaperRoot 의 조각과 설정. 시기를 못 읽은 조각은 그리지 않는다.
// 갓 그은 선은 가장 최근에 내 말로 적은 조각, 없으면 번호가 가장 큰 조각.
export function rootInput(state) {
  const drawn = state.roots.filter((r) => r.year !== null);
  const written = drawn.filter((r) => r.at && r.note.trim());
  const latest = written.length
    ? written.reduce((a, b) => (b.at >= a.at ? b : a)).id
    : drawn.length ? Math.max(...drawn.map((r) => r.id)) : null;
  return {
    fragments: drawn.map((r) => ({ id: r.id, year: r.year, label: r.name || shortName(r), title: told(r), tree: treeKey({ id: r.sprout_id }), mine: firstLine(r.note), leaf: LEAF_CLASS[r.leaf] })),
    options: { lanes: lanesOf(state), latest },
  };
}

// 설정에서 고를 수 있는 모델. 이 이름만 claude -p 에 넘긴다.
export const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'];

// 여백과 썰에 보내는 글의 기준.
export const LIVE = { minUnits: 2, minChars: 80, longChars: 160, maxUnits: 12, maxChars: 1200,
  taleChars: 500, taleMax: 2000 };
// 줄 비교: 들여쓰기 표시와 공백 차이는 같은 줄로 본다.
export const lineKey = (line) => line.replace(/^\s*(↳ |- )?/, '').replace(/\s+/g, ' ').trim();
// FNV-1a 32비트, 16진 8자리.
export function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
const sentencesOf = (line) => lineKey(line).split(/(?<=[.?!…])\s+/).filter((s) => s.length >= 2);
// 노트 → 문장들. 같은 문장은 한 번만. 본 글은 줄이 아니라 문장으로 기억한다.
export function units(note) {
  const found = new Map();
  for (const line of note.split('\n')) {
    for (const text of sentencesOf(line)) {
      const key = fnv(text);
      if (!found.has(key)) found.set(key, { text, line, key });
    }
  }
  return [...found.values()];
}
// 커서 줄의 마지막 문장이 아직 끝나지 않았으면 그 key. 이번에는 보내지 않는다.
export function holdKey(note, caret) {
  const last = sentencesOf(note.split('\n')[note.slice(0, caret).split('\n').length - 1] || '').at(-1);
  return last && !/[.?!…다요]$/.test(last) ? fnv(last) : null;
}
export const fresh = (note, seen, hold) => units(note).filter((u) => !seen.has(u.key) && u.key !== hold);
export const chars = (list) => list.reduce((n, u) => n + u.text.length, 0);
export const ready = (list) => (list.length >= LIVE.minUnits && chars(list) >= LIVE.minChars) || chars(list) >= LIVE.longChars;
