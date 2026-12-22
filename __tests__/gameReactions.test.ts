import {GameReactionManager, formatTime} from '../src/atlas/GameReactionManager';
import {fresh} from '../src/atlas/engine';

function fixture(total = 72, level = 6) {
  const manager = new GameReactionManager();
  const run = fresh();
  manager.reset(level, total, run);
  manager.resume(0);
  const clear = (now: number) => {
    const id = run.gone.length;
    run.gone.push(id);
    return manager.committed(run, id, now);
  };
  return {run, manager, clear};
}

it.each([36, 41, 72, 159, 240])('fires once at the exact crossing on a %i-arrow board, even during a rapid solve', total => {
  const {run, manager, clear} = fixture(total);
  const events: number[] = [];
  for (let i = 1; i <= total; i++) {
    const cue = clear(i * 35);
    if (cue?.percent) {
      expect(i).toBe(Math.ceil(total * cue.percent / 100));
      events.push(cue.percent);
    }
    expect(manager.committed(run, i - 1, i * 35)).toBeNull();
  }
  expect(events).toEqual([10, 25, 50, 75, 90, 100]);
  expect(manager.combo).toBe(total);
  expect(manager.finish(0, 700, 1)?.stars).toBe(3);
  expect(manager.finish(0, 700, 1)).toBeNull();
});

it('paces praise, raises combos, breaks a streak on collision and encourages recovery', () => {
  const {clear, run, manager} = fixture(240);
  expect(clear(10)?.kind).toBe('praise');
  expect(clear(60)).toBeNull();
  const sounds: string[] = [];
  for (let i = 3; i <= 15; i++) {
    const cue = clear(i * 1600);
    if (cue?.kind === 'combo' || cue?.kind === 'achievement') sounds.push(cue.sound!);
  }
  expect(sounds).toEqual(['combo_three','combo_five','combo_eight','combo_ten','combo_fifteen']);
  run.hearts--;
  expect(manager.committed(run, 23, 26000)?.kind).toBe('blocked');
  expect(manager.combo).toBe(0);
  expect(manager.committed(run, 23, 26001)).toBeNull();
  run.hearts--;
  expect(manager.committed(run, 23, 28000)?.kind).toBe('support');
  clear(29000);
  expect(manager.combo).toBe(1);
});

it('selects a single presentation when milestones, a streak and completion coincide', () => {
  const {clear, manager} = fixture(40);
  const cues = Array.from({length: 40}, (_, i) => clear(500 * i));
  expect(cues[9]?.kind).toBe('milestone');
  expect(cues[19]?.sound).toBe('halfway');
  expect(cues[39]?.kind).toBe('complete');
  expect(manager.finish(25, 600, 10)?.badges).not.toContain('10 levels cleared');
  expect(manager.result?.best).toBe(true);
});

it('preserves a partial run, excludes pauses, and resets all temporary state on restart', () => {
  const {manager, clear, run} = fixture(36);
  for (let i = 1; i <= 18; i++) clear(1000 * i);
  manager.pause(20000);
  const stats = manager.save(65000);
  expect(stats.elapsed).toBe(20000);
  manager.reset(6, 36, run, stats);
  expect(manager.combo).toBe(18);
  manager.resume(80000);
  expect(clear(81500)?.percent).toBeUndefined();
  expect(manager.save(81500).elapsed).toBe(21500);
  manager.reset(6, 36, fresh());
  expect(manager.cue).toBeNull();
  expect(manager.combo).toBe(0);
  expect(manager.save().elapsed).toBe(0);
  expect(formatTime(61000)).toBe('1:01');
});

it.each([500, 1000, 2000, 3000, 4000])('awards genuine first clears only for level %i', level => {
  const {manager, clear} = fixture(36, level);
  expect(manager.finish(0, 0, 50)).toBeNull();
  for (let i = 1; i <= 36; i++) clear(i * 500);
  const result = manager.finish(0, 585, 50)!;
  expect(result.badges).toEqual(['50 levels cleared', 'Level ' + level + ' conquered', 'Flawless', 'Quick clear', 'Legendary streak']);
  expect(result.best).toBe(false);
});

it.each([10, 50, 100])('requires a new record entry to mark %i unique clears', unique => {
  const {manager, clear} = fixture(36);
  for (let i = 1; i <= 36; i++) clear(i * 2000);
  const result = manager.finish(0, 585, unique)!;
  expect(result.badges).toContain(unique + ' levels cleared');
  expect(result.badges).not.toContain('Quick clear');
});

it('counts real misses including a revive and never awards a speed badge for unknown history', () => {
  const {manager, run, clear} = fixture(36);
  run.gone.push(0, 1);
  run.hearts = 1;
  run.revived = true;
  manager.reset(1, 36, run);
  manager.resume(5);
  for (let i = 3; i <= 36; i++) clear(i * 35);
  const result = manager.finish(585, 435, 100)!;
  expect(result.stars).toBe(1);
  expect(result.moves).toBe(39);
  expect(result.badges).toEqual(['Legendary streak']);
  expect(result.best).toBe(false);
});
