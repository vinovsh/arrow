import {layout, TOTAL} from '../src/atlas/catalog';
import {decode, fresh, hint, move, obstacle, pick, restore} from '../src/atlas/engine';

const first = decode(layout(1));

describe('4,000-level campaign', () => {
  it('keeps the reviewed order across bundle boundaries', () => {
    expect(TOTAL).toBe(4000);
    expect(first.paths).toHaveLength(17);
    expect(decode(layout(6)).paths).toHaveLength(40);
    expect(layout(501)[3].toLowerCase()).toContain('robot');
    expect(layout(4000).slice(0, 4)).toEqual([36, 34, 3, 'Crown']);
    expect(decode(layout(4000)).paths).toHaveLength(120);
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

  it('gives two hints and at most one earned hint without double charging', () => {
    let state = fresh();
    for (let n = 0; n < 2; n++) {
      const shown = hint(first, state);
      expect(hint(first, shown)).toBe(shown);
      expect(obstacle(first.paths[shown.focus], new Set(state.gone))).toBe(0);
      state = move(first, shown, shown.focus);
    }
    expect(hint(first, state)).toBe(state);
    const extra = hint(first, state, true);
    expect(extra.hintsUsed).toBe(3);
    const last = move(first, extra, extra.focus);
    expect(hint(first, last, true)).toBe(last);
  });

  it('restores legitimate partial runs and rejects an impossible move history', () => {
    const valid = hint(first, move(first, fresh(), 0));
    expect(restore(first, valid)).toEqual(valid);
    expect(restore(first, {...valid, gone: [1]})).toEqual(fresh());
    expect(restore(first, {...valid, gone: [0, 0]})).toEqual(fresh());
    expect(restore(first, {...valid, hearts: 0})).toEqual(fresh());
    expect(restore(first, {...valid, hintsUsed: -1})).toEqual(fresh());
  });
});
