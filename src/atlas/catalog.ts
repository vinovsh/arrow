import type {Layout} from './engine';

// Explicit import paths let Metro package the full, immutable campaign offline.
// Only require the selected range. Geometry is decoded for the active puzzle.
const loaders: Array<() => Layout[]> = [
  () => require('./boards/0001-0200.json'),
  () => require('./boards/0201-0400.json'),
  () => require('./boards/0401-0600.json'),
  () => require('./boards/0601-0800.json'),
  () => require('./boards/0801-1000.json'),
  () => require('./boards/1001-1200.json'),
  () => require('./boards/1201-1400.json'),
  () => require('./boards/1401-1600.json'),
  () => require('./boards/1601-1800.json'),
  () => require('./boards/1801-2000.json'),
  () => require('./boards/2001-2200.json'),
  () => require('./boards/2201-2400.json'),
  () => require('./boards/2401-2600.json'),
  () => require('./boards/2601-2800.json'),
  () => require('./boards/2801-3000.json'),
  () => require('./boards/3001-3200.json'),
  () => require('./boards/3201-3400.json'),
  () => require('./boards/3401-3600.json'),
  () => require('./boards/3601-3800.json'),
  () => require('./boards/3801-4000.json'),
];
export const PAGE = 25;
export const BOOK = 500;
export const TOTAL = loaders.length * 200;
export const labels = ['Normal', 'Hard', 'Expert', 'Master'];

export function layout(id: number): Layout {
  if (!Number.isInteger(id) || id < 1 || id > TOTAL) {
    throw new RangeError('Invalid level ' + id);
  }
  return loaders[Math.floor((id - 1) / 200)]()[(id - 1) % 200];
}
