import {getLevel} from '../src/game/levels';
import {GameEngine} from '../src/game/engine/GameEngine';
import {computeScore} from '../src/game/engine/ScoreManager';
import {HitTester} from '../src/game/engine/HitTester';
import {escapeProgress, escapeDurationMs} from '../src/config/arrowMotion';
import type {Level} from '../src/game/models/types';

it('makes every gold objective achievable and correctly tracks newly freed arrows', () => {
  for (let id = 5; id <= 500; id += 5) {
    const e = new GameEngine(getLevel(id) as Level);
    const goal = e.challenge.gold!;
    expect(goal).toBeDefined();
    for (const i of [...goal.prerequisites, goal.index]) {
      const before = new Set(e.detector.freeIndices());
      expect(e.resolveTap(i).kind).toBe('escaped');
      expect(e.challenge.released).toEqual(e.detector.freeIndices().filter(j => !before.has(j)));
    }
    expect(e.challenge.moves).toBeLessThanOrEqual(goal.budget);
    expect(e.challenge.goldWon).toBe(true);
    expect(e.challenge.bonus).toBeGreaterThanOrEqual(150);
    e.restart();
    expect(e.challenge.goldActive).toBe(true);
    expect(e.challenge.bonus).toBe(0);
    expect(e.challenge.released).toEqual([]);
  }
});

it('allows immediate follow-up taps and adds their bonus once', () => {
  const e = new GameEngine(getLevel(2) as Level);
  expect(e.resolveTap(1).kind).toBe('blocked');
  expect(e.hearts).toBe(3);
  expect(e.resolveTap(4).kind).toBe('escaped');
  expect(e.resolveTap(1).kind).toBe('escaped');
  expect(e.challenge.released).toEqual([0, 2]);
  expect(e.resolveTap(2).kind).toBe('escaped');
  expect(e.resolveTap(2).kind).toBe('ignored');
  expect(e.challenge.chain).toBe(3);
  expect(e.challenge.bonus).toBe(30);
  const input = {n: 5, blockedTaps: 1, hintsUsed: 0, elapsedSeconds: 8, parTime: 35};
  expect(computeScore({...input, challengeBonus: 30}).total).toBe(computeScore(input).total + 30);
});

it('keeps the main puzzle playable when a gold target expires', () => {
  const e = new GameEngine(getLevel(25) as Level);
  const goal = e.challenge.gold!;
  while (e.activeCount) {
    const choices = e.detector.freeIndices();
    e.resolveTap(choices.find(i => !goal.prerequisites.includes(i) && i !== goal.index) ?? choices[0]);
  }
  expect(e.challenge.goldWon).toBe(false);
  expect(e.challenge.goldActive).toBe(false);
});

it('does not guess on the exact boundary between two paths', () => {
  const tester = new HitTester([0, 1].map(x => ({
    id: String(x), cells: [{x,y:0}, {x,y:1}], direction: 'D', color: 'white',
  })));
  expect(tester.hitTest(1, 0.8, 0.7, () => true)).toBe(-1);
  expect(tester.hitTest(1.1, 0.8, 0.7, () => true)).toBe(1);
});

it('moves on the first frame and bounds even the longest flight', () => {
  expect(escapeDurationMs(1, 320)).toBeGreaterThanOrEqual(220);
  expect(escapeDurationMs(1280, 320)).toBeLessThanOrEqual(380);
  expect(escapeProgress(16 / 380)).toBeGreaterThan(0.04);
});
