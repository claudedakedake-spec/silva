// 판과 필기장의 계산. DOM 을 쓰지 않는다.

// shortcut: 자동 배치는 저장된 카드와 겹칠 수 있다. 겹침이 불편해지면 충돌 밀어내기를 더한다.
// 결과 Map 의 순서는 트리 깊이 우선 순서다.
export function place(branches, folded = new Set()) {
  const children = (b) => (folded.has(b.id) ? [] : branches.filter((c) => c.parent_id === b.id));
  const auto = new Map();
  let leaf = 0;
  const lay = (b, depth) => {
    const ys = children(b).map((c) => lay(c, depth + 1));
    const y = ys.length ? (ys[0] + ys.at(-1)) / 2 : 24 + leaf++ * 120;
    auto.set(b.id, { x: depth * 330 + 24, y });
    return y;
  };
  const out = new Map();
  const top = (b) => Math.min(auto.get(b.id).y, ...children(b).map(top));
  const settle = (b, parent) => {
    const mine = auto.get(b.id);
    let at = mine;
    if (b.x != null && b.y != null) at = { x: b.x, y: b.y };
    else if (parent) {
      const from = out.get(parent.id);
      const base = auto.get(parent.id);
      // 음수 자리는 스크롤로 닿을 수 없다. 카드를 하나씩 0으로 자르면 겹치므로 형제 묶음을 함께 내린다.
      const down = Math.max(from.y - base.y, -Math.min(...children(parent).map(top)));
      at = { x: Math.max(0, from.x + mine.x - base.x), y: mine.y + down };
    }
    out.set(b.id, at);
    for (const c of children(b)) settle(c, b);
  };
  const trunk = branches.find((b) => !b.parent_id);
  if (trunk) {
    lay(trunk, 0);
    settle(trunk);
  }
  return out;
}

// 커서가 있는 줄(선택이면 걸친 모든 줄)을 들여쓰거나 내어쓴다. 바꿀 범위와 새 글을 돌려준다.
export function indentLines(value, start, end, back) {
  const from = start ? value.lastIndexOf('\n', start - 1) + 1 : 0;
  // 선택이 다음 줄 맨 앞에서 끝나면 그 줄은 빼고 센다.
  const last = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const next = value.indexOf('\n', last);
  const to = next < 0 ? value.length : next;
  const text = value.slice(from, to).split('\n').map((line) => {
    if (back) return line.startsWith(' ') ? line.replace(/^ {1,2}/, '') : line.replace(/^↳ /, '');
    const [, space, rest] = line.match(/^( *)(.*)$/);
    return `  ${space}${/^(↳ |- )/.test(rest) ? '' : '↳ '}${rest}`;
  }).join('\n');
  return { from, to, text };
}

// Enter 뒤에 이어 넣을 앞부분. 내용 없이 ↳ 만 있는 줄이면 목록을 끝낸다.
export function carryIndent(line) {
  const [, space, mark = '', rest] = line.match(/^( *)(↳ )?(.*)$/);
  return mark && !rest.trim() ? '' : space + mark;
}
