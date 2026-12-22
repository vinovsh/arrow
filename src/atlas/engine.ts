// Stable wire format shared by the Android drawing surface and the pack audit.
export type Layout = [number, number, number, string, string];
type Vector = [number, number];
const directions: Record<string, Vector> = {
  R: [1, 0], L: [-1, 0], D: [0, 1], U: [0, -1],
};

export interface Arrow {
  id: number;
  points: Vector[];
  lane: Array<{id: number; distance: number}>;
}
export interface Board {
  grid: Layout;
  paths: Arrow[];
  occupied: Int16Array;
}

export function decode(grid: Layout): Board {
  const [w, h, , , code] = grid;
  const occupied = new Int16Array(w * h).fill(-1);
  const paths: Arrow[] = code.split('.').map((s, id) => {
    let x = s.charCodeAt(0) - 65;
    let y = s.charCodeAt(1) - 65;
    const points: Vector[] = [];
    for (let i = 1; i < s.length; i++) {
      if (i > 1) {
        const [dx, dy] = directions[s[i]];
        x += dx;
        y += dy;
      }
      if (x < 0 || x >= w || y < 0 || y >= h || occupied[y * w + x] !== -1) {
        throw new Error('Invalid arrow overlap or coordinate');
      }
      occupied[y * w + x] = id;
      points.push([x, y]);
    }
    if (points.length < 2) {
      throw new Error('No arrow direction');
    }
    return {id, points, lane: []};
  });

  for (const path of paths) {
    const p = path.points;
    const [x, y] = p[p.length - 1];
    const [px, py] = p[p.length - 2];
    const dx = x - px;
    const dy = y - py;
    const seen = new Set<number>();
    for (let k = 1; ; k++) {
      const a = x + dx * k;
      const b = y + dy * k;
      if (a < 0 || a >= w || b < 0 || b >= h) {
        break;
      }
      const id = occupied[b * w + a];
      if (id >= 0 && !seen.has(id)) {
        path.lane.push({id, distance: k});
        seen.add(id);
      }
    }
  }
  return {grid, paths, occupied};
}

export function obstacle(path: Arrow, removed: Set<number>): number {
  for (const item of path.lane) {
    if (!removed.has(item.id)) {
      return item.distance;
    }
  }
  return 0;
}

// Every edge has unit length. Check only paths touching the 3x3 neighbourhood.
// Distance is measured to the stroke including its bends. Exact ties are misses.
export function pick(board: Board, removed: Set<number>, x: number, y: number, radius: number): number {
  const [w, h] = board.grid;
  const cx = Math.round(x);
  const cy = Math.round(y);
  const seen = new Set<number>();
  let best = -1;
  let distance = radius * radius;
  let tie = false;
  for (let v = Math.max(0, cy - 1); v <= Math.min(h - 1, cy + 1); v++) {
    for (let u = Math.max(0, cx - 1); u <= Math.min(w - 1, cx + 1); u++) {
      const id = board.occupied[v * w + u];
      if (id < 0 || removed.has(id) || seen.has(id)) {
        continue;
      }
      seen.add(id);
      const p = board.paths[id].points;
      let nearest = Infinity;
      for (let i = 1; i < p.length; i++) {
        const [ax, ay] = p[i - 1];
        const [bx, by] = p[i];
        // Axis-aligned edges use a clamped projection on the varying axis.
        const ex = ax === bx ? x - ax : x - Math.max(Math.min(ax, bx), Math.min(x, Math.max(ax, bx)));
        const ey = ay === by ? y - ay : y - Math.max(Math.min(ay, by), Math.min(y, Math.max(ay, by)));
        nearest = Math.min(nearest, ex * ex + ey * ey);
      }
      if (nearest < distance - 1e-7) {
        distance = nearest;
        best = id;
        tie = false;
      } else if (Math.abs(nearest - distance) < 1e-7) {
        tie = true;
      }
    }
  }
  return tie ? -1 : best;
}

export interface Attempt {
  gone: number[];
  hearts: number;
  hintsUsed: number;
  revives: number;
  bad: number;
  focus: number;
}

export function fresh(): Attempt {
  return {gone: [], hearts: 3, hintsUsed: 0, revives: 0, bad: -1, focus: -1};
}

// Revalidate saved moves against the actual board so corrupt saves cannot strand a player.
export function restore(board: Board, saved: (Partial<Attempt> & {revived?: boolean}) | null): Attempt {
  // 3.3 stored one boolean. Count every earned continuation from now on.
  const revives = saved?.revives ?? (saved?.revived === true ? 1 : 0);
  if (!saved || !Number.isSafeInteger(revives) || revives < 0 || revives > Number.MAX_SAFE_INTEGER - 3 ||
      !Array.isArray(saved.gone) || saved.gone.length >= board.paths.length ||
      ![1, 2, 3].includes(saved.hearts ?? 0) || !Number.isSafeInteger(saved.hintsUsed) || saved.hintsUsed! < 0) {
    return fresh();
  }
  const gone = new Set<number>();
  const live = (id: number) => Number.isInteger(id) && !!board.paths[id] && !gone.has(id);
  for (const id of saved.gone) {
    if (!live(id) || obstacle(board.paths[id], gone)) {
      return fresh();
    }
    gone.add(id);
  }
  const focus = saved.focus ?? -1;
  const bad = saved.bad ?? -1;
  return {
    gone: [...gone], revives,
    hearts: saved.hearts!, hintsUsed: saved.hintsUsed!,
    bad: live(bad) ? bad : -1,
    focus: live(focus) && !obstacle(board.paths[focus], gone) ? focus : -1,
  };
}

export function move(board: Board, attempt: Attempt, id: number): Attempt {
  const removed = new Set(attempt.gone);
  if (!attempt.hearts || !Number.isInteger(id) || !board.paths[id] || removed.has(id)) {
    return attempt;
  }
  if (obstacle(board.paths[id], removed)) {
    return {...attempt, hearts: attempt.hearts - 1, bad: id, focus: -1};
  }
  return {...attempt, gone: [...attempt.gone, id], focus: -1, bad: attempt.bad === id ? -1 : attempt.bad};
}

// Prefer a legal exit that frees the most other paths. Break ties by length.
// Session owns the balance. This pure selector counts only a newly shown path.
export function hint(board: Board, attempt: Attempt): Attempt {
  if (!attempt.hearts || attempt.focus >= 0) {
    return attempt;
  }
  const removed = new Set(attempt.gone);
  let rank = -1;
  let focus = -1;
  for (const p of board.paths) {
    if (removed.has(p.id) || obstacle(p, removed)) {
      continue;
    }
    removed.add(p.id);
    let score = (p.points.length - 1) / 120;
    for (const q of board.paths) {
      if (!removed.has(q.id) && !obstacle(q, removed)) {
        score++;
      }
    }
    removed.delete(p.id);
    if (score > rank) {
      rank = score;
      focus = p.id;
    }
  }
  return focus < 0 ? attempt : {...attempt, focus, hintsUsed: attempt.hintsUsed + 1};
}
