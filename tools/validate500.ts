/** Structural audit, difficulty gates, uniqueness and random engine play for all 500. */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {
  packLevel,
  unpackLevel,
  type LevelPack,
} from '../src/game/levels/codec.ts';
import {
  validate,
  randomPlayStaysSolvable,
} from '../src/game/engine/LevelValidator.ts';
import {headFacesOwnBody} from '../src/game/models/types.ts';
import {createRng} from '../src/utils/rng.ts';
import {planFor} from './design500.ts';
/** Ignore arrow IDs and all eight rotations/reflections when checking originality. */
function canonicalKey(level: ReturnType<typeof unpackLevel>): string {
  const n = level.gridSize - 1,
    keys: string[] = [];
  for (let transform = 0; transform < 8; transform++) {
    keys.push(
      level.arrows
        .map(a =>
          a.cells
            .map(p => {
              let x = transform >= 4 ? n - p.x : p.x,
                y = p.y;
              for (let turn = 0; turn < transform % 4; turn++) {
                const previous = x;
                x = n - y;
                y = previous;
              }
              return `${x},${y}`;
            })
            .join(' '),
        )
        .sort()
        .join('|'),
    );
  }
  return `${level.gridSize}:` + keys.sort()[0];
}
const root = join(import.meta.dirname, '..'),
  rng = createRng(50020261013),
  seen = new Set<string>();
let count = 0,
  plays = 0;
for (let first = 1; first <= 500; first += 25) {
  const last = first + 24;
  const pack = JSON.parse(
    readFileSync(
      join(
        root,
        `src/game/levels/packs/pack_${String(first).padStart(3, '0')}_${String(
          last,
        ).padStart(3, '0')}.json`,
      ),
      'utf8',
    ),
  ) as LevelPack;
  if (
    pack.from !== first ||
    pack.to !== last ||
    pack.v !== 1 ||
    pack.levels.length !== 25
  ) {
    throw Error(`Pack range ${first}`);
  }
  for (const [offset, packed] of pack.levels.entries()) {
    const level = unpackLevel(packed),
      v = validate(level),
      s = v.signals;
    if (
      level.id !== first + offset ||
      !v.solvable ||
      v.errors.length ||
      !s ||
      v.difficulty !== level.difficulty ||
      JSON.stringify(packLevel(level)) !== JSON.stringify(packed) ||
      level.arrows.length > 254 ||
      level.decor?.length ||
      level.arrows.some(headFacesOwnBody)
    ) {
      throw Error(`Invalid level ${level.id}: ${v.errors}`);
    }
    const fingerprint = canonicalKey(level);
    if (seen.has(fingerprint)) {
      throw Error(`Duplicate level ${level.id}`);
    }
    seen.add(fingerprint);
    const d = planFor(level.id);
    const lengths = level.arrows.map(a => a.cells.length);
    const forks = v.freeCounts.filter((n, i) => i > 0 && n > v.freeCounts[i - 1]);
    const area = Array.from({length: d.grid ** 2}, (_, k) =>
      d.allows(k % d.grid, Math.floor(k / d.grid)),
    ).filter(Boolean).length;
    if (
      level.gridSize !== d.grid ||
      level.band !== d.tier ||
      level.theme !== d.title ||
      Math.min(...lengths) < 4 ||
      Math.max(...lengths) > 64 ||
      level.parTime !== v.parTime ||
      level.arrows.some(a => a.cells.some(p => !d.allows(p.x, p.y))) ||
      (level.id > 1 && s.blockedStart === 0) ||
      (level.id > 5 && level.id !== 12 && (
        s.depth < 3 || !forks.length ||
        s.occupancy * d.grid * d.grid / area < 0.6 ||
        v.freeCounts[0] > lengths.length * (d.finale ? 0.34 : 0.56) + (d.finale ? 1 : 0)
      ))
    ) {
      throw Error('Design gate ' + level.id);
    }
    for (let run = 0; run < 20; run++) {
      if (!randomPlayStaysSolvable(level, () => rng.next())) {
        throw Error(`Random play deadlock ${level.id}`);
      }
      plays++;
    }
    count++;
  }
}
console.log(
  'PASS: ' + count + ' unique boards, 20 packs, shape and unlock checks, ' + plays + ' random solves.',
);
