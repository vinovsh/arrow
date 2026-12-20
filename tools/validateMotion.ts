/** Exercise the same hit-testing, scoring and drawing code as the app. Node 24. */
import {strict as assert} from 'node:assert';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {unpackLevel, type LevelPack} from '../src/game/levels/codec.ts';
import {GameEngine} from '../src/game/engine/GameEngine.ts';
import {
  buildArrowGeometry,
  prepareRopeMotion,
  drawRopeFrame,
  exitTravelDistance,
} from '../src/game/renderer/arrowGeometry.ts';
import {
  escapeDurationMs,
  escapeProgress,
  escapeStretch,
} from '../src/config/arrowMotion.ts';
import {computeBoardMetrics} from '../src/utils/layout.ts';
import {createRng} from '../src/utils/rng.ts';

const folder = join(import.meta.dirname, '../src/game/levels/packs');
const rng = createRng(1234);
let boards = 0;
let taps = 0;
let frames = 0;
let goldWins = 0;

for (const filename of readdirSync(folder).filter(n => n.endsWith('.json')).sort()) {
  const pack: LevelPack = JSON.parse(readFileSync(join(folder, filename), 'utf8'));
  for (const packed of pack.levels) {
    const level = unpackLevel(packed);
    const engine = new GameEngine(level);
    const {cellSize, size, originX, originY} = computeBoardMetrics(360, 524, level.gridSize);
    const gold = engine.challenge.gold;
    const path = gold ? [...gold.prerequisites, gold.index] : [];
    boards++;
    while (engine.activeCount) {
      const before = engine.detector.freeIndices();
      const index = path.shift() ?? rng.pick(before);
      const arrow = level.arrows[index];
      const staticShape = buildArrowGeometry(arrow, cellSize);
      const hit = engine.hitTest(
        staticShape.headCentre.x / cellSize,
        staticShape.headCentre.y / cellSize,
        cellSize,
        1,
      );
      assert.equal(hit, index);
      assert.equal(engine.resolveTap(hit).kind, 'escaped');
      assert.deepEqual(
        engine.challenge.released,
        engine.detector.freeIndices().filter(n => !before.includes(n)),
      );
      taps++;
      const direction = arrow.direction;
      const clearance = direction === 'U' || direction === 'D' ? originY : originX;
      const m = prepareRopeMotion(arrow, level.gridSize, cellSize, clearance);
      const travel = exitTravelDistance(arrow, level.gridSize, cellSize, clearance);
      const duration = escapeDurationMs(travel, size);
      assert(duration >= 220 && duration <= 380);
      for (let step = 0; step <= 12; step++) {
        const p = step / 12;
        const frame = drawRopeFrame(m, escapeProgress(p) * travel, escapeStretch(p));
        assert(frame.body.length > 3 && frame.head.length > 3);
        assert(!/NaN|Infinity/.test(frame.body + frame.head));
        if (step === 0) {
          assert.equal(frame.body, staticShape.body);
          assert.equal(frame.head, staticShape.head);
        }
        if (step === 12) {
          const [, x, y] = frame.body.split(' ').map(Number);
          const beyond = {
            U: y < -clearance, D: y > size + clearance,
            L: x < -clearance, R: x > size + clearance,
          };
          assert(beyond[direction], 'Visible tail on level ' + level.id);
        }
        frames++;
      }
    }
    if (gold) {
      assert(engine.challenge.goldWon);
      goldWins++;
    }
    engine.restart();
    assert.equal(engine.challenge.bonus, 0);
  }
}
assert.equal(boards, 500);
assert.equal(goldWins, 100);
console.log('PASS: ' + boards + ' boards, ' + taps + ' taps, ' + frames + ' frames, ' + goldWins + ' gold wins.');
