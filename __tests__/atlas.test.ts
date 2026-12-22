import {layout, TOTAL} from '../src/atlas/catalog';
import {decode, fresh, hint, move, obstacle, pick, restore} from '../src/atlas/engine';

const first = decode(layout(1));

describe('4,000-level campaign', () => {
  it('keeps the reviewed order across bundle boundaries', () => {
    expect(TOTAL).toBe(4000);
    expect(first.paths).toHaveLength(4);
    expect(first.grid[3]).toBe('Tutorial');
    expect(decode(layout(2)).paths).toHaveLength(41);
    expect(decode(layout(6)).paths).toHaveLength(72);
    expect(layout(501)[3].toLowerCase()).toContain('robot');
    expect(layout(4000).slice(0, 4)).toEqual([46, 46, 3, 'Crown']);
    expect(decode(layout(4000)).paths).toHaveLength(240);
    expect(() => layout(0)).toThrow();
    expect(() => layout(4001)).toThrow();
  });

  it('charges one heart per collision and ignores misses and duplicate exits', () => {
    const initial = fresh();
    expect(move(first, initial, -1)).toBe(initial);
    const lost = move(first, initial, 1);
    expect(lost.hearts).toBe(2);
    expect(lost.gone).toHaveLength(0);
    const after = move(first, lost, 0);
    expect(after.gone).toEqual([0]);
    expect(move(first, after, 0)).toBe(after);
    expect(after.hearts).toBe(2);
    expect(move(first, {...after, hearts: 0}, 2).gone).toEqual([0]);
  });

  it('rejects ties and lets a player tap the middle of a segment', () => {
    const board = decode([2, 2, 0, 'Test', 'AAD.BAD']);
    expect(pick(board, new Set(), .5, .5, .73)).toBe(-1);
    expect(pick(board, new Set(), .05, .5, .73)).toBe(0);
    expect(pick(board, new Set([0]), .5, .5, .73)).toBe(1);
  });

  it('makes a new lane available immediately after a successful tap', () => {
    const board = decode([3, 2, 0, 'Test', 'AAR.CAD']);
    expect(obstacle(board.paths[0], new Set())).toBe(1);
    const next = move(board, fresh(), 1);
    expect(move(board, next, 0).gone).toEqual([1, 0]);
  });

  it('guides the four tutorial exits in order and never charges twice for a highlighted arrow', () => {
    let state = fresh();
    for (let n = 0; n < 4; n++) {
      const open = first.paths.filter(p => !state.gone.includes(p.id) && !obstacle(p, new Set(state.gone)));
      expect(open.map(p => p.id)).toEqual([n]);
      const shown = hint(first, state);
      expect(shown.focus).toBe(n);
      expect(hint(first, shown)).toBe(shown);
      state = move(first, shown, shown.focus);
    }
    expect(state.hintsUsed).toBe(4);
    expect(hint(first, state)).toBe(state);
  });

  it('restores legitimate partial runs and rejects an impossible move history', () => {
    const valid = hint(first, move(first, fresh(), 0));
    expect(restore(first, valid)).toEqual(valid);
    expect(restore(first, {...valid, gone: [1]})).toEqual(fresh());
    expect(restore(first, {...valid, gone: [0, 0]})).toEqual(fresh());
    expect(restore(first, {...valid, hearts: 0})).toEqual(fresh());
    expect(restore(first, {...valid, hintsUsed: -1})).toEqual(fresh());
    expect(restore(first, {...valid, hintsUsed: 9, revives: 3, hearts: 1})).toMatchObject({hintsUsed: 9, revives: 3});
    expect(restore(first, {...valid, revives: undefined, revived: true, hearts: 1}).revives).toBe(1);
  });
});
