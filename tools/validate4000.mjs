import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {decode, obstacle, pick, hint, fresh, move} from '../src/atlas/engine.ts';
import {layout, TOTAL} from '../src/atlas/catalog.ts';

globalThis.require = createRequire(new URL('../src/atlas/catalog.ts', import.meta.url));
const all = Array.from({length: TOTAL}, (_, n) => layout(n + 1));
assert.equal(TOTAL, 4000);
assert.equal(createHash('sha256').update(JSON.stringify(all)).digest('hex'),
  '3145b6b943d688c42c9c6e79c6b94e54ed8fed939980087940b0886ae7d785e1',
  'The board list or its order changed from the reviewed 4,000-level preview');

function canonical(paths) {
  const variants = [];
  for (const swap of [false, true]) {
    for (const a of [1, -1]) {
      for (const b of [1, -1]) {
        let left = Infinity, top = Infinity;
        const rotated = paths.map(p => p.points.map(([x, y]) => {
          const u = (swap ? y : x) * a, v = (swap ? x : y) * b;
          left = Math.min(left, u);
          top = Math.min(top, v);
          return [u, v];
        }));
        variants.push(rotated.map(path => path.map(([x, y]) =>
          String.fromCharCode(128 + (x - left) * 128 + y - top)).join('')).sort().join('|'));
      }
    }
  }
  return variants.sort()[0];
}

let single = 0, arrows = 0, taps = 0, solves = 0, seed = 501;
const seen = new Set(), outlines = new Set();
for (const [i, grid] of all.entries()) {
  const board = decode(grid);
  const {paths} = board;
  const n = paths.length;
  arrows += n;
  const key = canonical(paths);
  assert(!seen.has(key), 'Duplicate level ' + (i + 1));
  seen.add(key);
  outlines.add(grid[3]);
  const removed = new Set();
  for (const path of paths) {
    let prev;
    for (const xy of path.points) {
      const [x, y] = xy;
      assert.equal(pick(board, removed, x, y, .55), path.id);
      taps++;
      if (prev) {
        assert.equal(pick(board, removed, (prev[0] + x) / 2, (prev[1] + y) / 2, .55), path.id);
        taps++;
      }
      prev = xy;
    }
  }
  let depth = 0;
  while (removed.size < n) {
    const open = paths.filter(p => !removed.has(p.id) && !obstacle(p, removed));
    assert(open.length > 0, 'Deadlock at ' + (i + 1));
    if (!depth) {
      assert(open.length <= 2);
      if (open.length === 1) single++;
      if ((i + 1) % 25 === 0) {
        assert.equal(open.length, 1);
      }
      const recommendation = hint(board, fresh());
      assert(open.some(p => p.id === recommendation.focus));
    }
    open.forEach(p => removed.add(p.id));
    depth++;
  }
  assert(depth * 2 >= n);
  for (let j = 0; j < 20; j++) {
    const gone = new Set();
    let state = fresh();
    while (gone.size < n) {
      const open = paths.filter(p => !gone.has(p.id) && !obstacle(p, gone));
      assert(open.length > 0);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const chosen = open[Math.floor(seed / 4294967296 * open.length)].id;
      if (j === 0) {
        state = move(board, state, chosen);
        assert.equal(state.gone.length, gone.size + 1);
        assert.equal(state.hearts, 3);
      }
      gone.add(chosen);
    }
    solves++;
  }
}
assert.equal(single, 3199);
assert.equal(arrows, 463123);
console.log({layouts: seen.size, outlines: outlines.size, arrows, single, taps, solves});
