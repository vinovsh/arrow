/** The hand-authored introduction and first chapter must match the live generator. */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {packLevel, type LevelPack} from '../src/game/levels/codec.ts';
import {validate} from '../src/game/engine/LevelValidator.ts';
import {buildLevel} from './design500.ts';

const file = join(import.meta.dirname, '../src/game/levels/packs/pack_001_025.json');
const pack: LevelPack = JSON.parse(readFileSync(file, 'utf8'));
for (const [index, packed] of pack.levels.entries()) {
  const level = buildLevel(index + 1);
  if (JSON.stringify(packLevel(level)) !== JSON.stringify(packed)) {
    throw Error('Stale opening level ' + level.id);
  }
  const free = validate(level).freeCounts[0];
  if (free < 2 || (level.id <= 5 && level.arrows.length > 9)) {
    throw Error('Opening difficulty ' + level.id);
  }
}
console.log('PASS: all 25 opening levels match the generator and have multiple entry points.');
