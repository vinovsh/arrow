import {AppState, DeviceEventEmitter} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Session} from '../src/atlas/Session';
import {Audio} from '../src/audio/AudioService';
import {Ads} from '../src/ads/AdService';
import {obstacle} from '../src/atlas/engine';

jest.mock('../src/audio/AudioService', () => ({
  Audio: {
    duckMusic: jest.fn(), playCelebration: jest.fn(), play: jest.fn(), playArrowMove: jest.fn(), playBlocked: jest.fn(),
    stopMusic: jest.fn(), preload: jest.fn().mockResolvedValue(undefined), startMusic: jest.fn(),
  },
}));
jest.mock('../src/ads/AdService', () => ({
  Ads: {enabled: true, showRewarded: jest.fn()},
}));

const key = 'arrow-escape/atlas/v1/';
// Previously beaten boards remain available as replays while level six is current.
const olderScores = {1: 585, 2: 635, 3: 590, 4: 550, 5: 400, 4000: 2625};
let game: Session;
let dispose: () => void;
const reward = Ads.showRewarded as jest.Mock;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  reward.mockReset();
  await AsyncStorage.clear();
  await AsyncStorage.setItem(key + 'scores', JSON.stringify(olderScores));
  game = new Session();
  dispose = game.connect();
  await game.load();
  await game.enter(6);
});
afterEach(() => {
  dispose();
  jest.clearAllTimers();
  jest.useRealTimers();
});

function tap(id: number, action = 'tap', session = game.serial) {
  const [x, y] = game.board.paths[id].points[0];
  DeviceEventEmitter.emit('ArrowSurfaceInput', {action, session, x, y, radius: .73});
}

function lose() {
  for (let i = 0; i < 3; i++) {
    tap(2);
    jest.advanceTimersByTime(650);
  }
  expect(game.panel).toBe('failed');
}

it('inspects paths for free, ignores a second bump and rejects stale board events', async () => {
  tap(1, 'hold');
  expect(game.inspect).toBe(1);
  expect(game.run.hearts).toBe(3);
  game.measure();
  tap(1);
  expect(game.run.hearts).toBe(3);
  tap(1);
  tap(1);
  expect(game.run.hearts).toBe(2);
  const serial = game.serial;
  await game.enter(6, true);
  tap(1, 'tap', serial);
  expect(game.run.hearts).toBe(3);
});

it('repeatedly earns one heart at zero, keeps progress and remembers every collision', async () => {
  tap(0);
  lose();
  reward.mockResolvedValueOnce(false);
  await game.reward();
  expect(game.panel).toBe('failed');
  expect(game.run.hearts).toBe(0);
  for (let i = 1; i <= 3; i++) {
    reward.mockResolvedValueOnce(true);
    await Promise.all([game.reward(), game.reward()]);
    expect(game.panel).toBe('play');
    expect(game.run).toMatchObject({hearts: 1, revives: i, gone: [0]});
    expect(reward).toHaveBeenCalledTimes(i + 1);
    expect(reward).toHaveBeenLastCalledWith('extra-life');
    if (i === 3) break;
    tap(2);
    jest.advanceTimersByTime(650);
    expect(game.panel).toBe('failed');
  }
  await game.enter(6);
  expect(game.run.revives).toBe(3);
  while (game.left) {
    const gone = new Set(game.run.gone);
    tap(game.board.paths.find(p => !gone.has(p.id) && !obstacle(p, gone))!.id);
  }
  expect(game.reactions.result).toMatchObject({moves: 77, stars: 1});
  await game.enter(6, true);
  expect(game.run).toMatchObject({hearts: 3, revives: 0, gone: []});
});

it('offers a heart even on the tutorial and ignores the old opening layout', async () => {
  await AsyncStorage.setItem(key + 'attempt/dense/1', JSON.stringify({gone: [0], hearts: 2, hintsUsed: 2}));
  await game.enter(1);
  expect(game.tutorialFocus).toBe(0);
  expect(game.guidance).toContain('blue arrow');
  game.reveal();
  expect(game.hintsLeft).toBe(3);
  lose();
  reward.mockResolvedValueOnce(true);
  await game.reward();
  expect(game.run.hearts).toBe(1);
  tap(0);
  expect(game.tutorialFocus).toBe(1);
  tap(1);
  expect(game.tutorialFocus).toBe(-1);
  expect(game.guidance).toContain('clear path');
});

it('uses three hints through level ten, one from eleven onward and restores the allowance on replay', async () => {
  await AsyncStorage.setItem(key + 'scores', JSON.stringify(Object.fromEntries(
    Array.from({length: 10}, (_, i) => [i + 1, 500]))));
  await game.load();
  for (let id = 1; id <= 11; id++) {
    await game.enter(id);
    expect(game.hintsLeft).toBe(id <= 10 ? 3 : 1);
  }
  game.reveal();
  expect(game.hintsLeft).toBe(0);
  game.reveal();
  expect(game.panel).toBe('hint');
  game.close();
  await game.enter(11, true);
  expect(game.hintsLeft).toBe(1);
});

it('always offers two hints at zero, retries after dismissal or failure and saves unused rewards', async () => {
  for (let i = 0; i < 3; i++) {
    game.reveal();
    if (i < 2) game.reveal();
    expect(game.hintsLeft).toBe(2 - i);
    tap(game.run.focus);
  }
  game.reveal();
  expect(game.panel).toBe('hint');
  expect(reward).not.toHaveBeenCalled();
  reward.mockRejectedValueOnce(new Error('No ad')).mockResolvedValueOnce(false);
  for (let i = 0; i < 2; i++) {
    await game.reward();
    expect(game.hintsLeft).toBe(0);
    expect(game.busy).toBe(false);
    expect(game.panel).toBe('hint');
    game.close();
    game.reveal();
  }
  for (let cycle = 0; cycle < 3; cycle++) {
    expect(game.panel).toBe('hint');
    reward.mockResolvedValueOnce(true);
    await Promise.all([game.reward(), game.reward()]);
    expect(reward).toHaveBeenCalledTimes(3 + cycle);
    expect(reward).toHaveBeenLastCalledWith('extra-hint');
    expect(game.playable).toBe(true);
    expect(game.hintsLeft).toBe(2);
    expect(game.run.hintsUsed).toBe(3 + cycle * 2);
    expect(game.run.focus).toBe(-1);
    game.reveal();
    expect(game.hintsLeft).toBe(1);
    tap(game.run.focus);
    const other = new Session();
    await other.load();
    expect(other.hintsLeft).toBe(1);
    expect(other.run).toEqual(game.run);
    game.reveal();
    expect(game.hintsLeft).toBe(0);
    tap(game.run.focus);
    game.reveal();
  }
});

it('keeps separate attempts across sessions and clears only the restarted one', async () => {
  tap(0);
  game.reveal();
  const previous = game.run;
  await game.enter(4000);
  tap(0);
  const second = new Session();
  await second.load();
  await second.enter(6);
  expect(second.run).toEqual(previous);
  await second.enter(6, true);
  await second.enter(4000);
  expect(second.left).toBe(239);
  await second.enter(6);
  expect(second.left).toBe(72);
});

it('accepts back-to-back exits and never grants duplicate score for a replay', async () => {
  const solve = () => {
    for (let i = 0; i < game.board.paths.length; i++) {
      const gone = new Set(game.run.gone);
      const exit = game.board.paths.find(p => !gone.has(p.id) && !obstacle(p, gone))!;
      tap(exit.id);
    }
    expect(game.left).toBe(0);
    expect(game.panel).toBe('play');
    tap(0, 'settled');
    expect(game.celebrating).toBe(true);
    expect(game.birdAction).toBe('win');
    tap(0, 'settled');
    jest.advanceTimersByTime(1200);
    expect(game.panel).toBe('won');
  };
  solve();
  const best = game.score;
  expect(best).toBeGreaterThan(0);
  await game.enter(6, true);
  solve();
  expect(game.score).toBe(best);
  expect(game.records.size).toBe(Object.keys(olderScores).length + 1);
  expect(game.starsFor(6)).toBe(3);
  expect(game.current).toBe(7);
});

it('preserves scores and settings but skips 3.0 arrow IDs on upgrade', async () => {
  const root = 'arrow-escape/atlas/v1/';
  await AsyncStorage.setItem(root + 'settings', JSON.stringify({last: 4000, motion: false}));
  await AsyncStorage.setItem(root + 'scores', JSON.stringify({6: 550, 4000: 2425}));
  await AsyncStorage.setItem(root + 'attempt/4000', JSON.stringify({
    gone: [0], hintsUsed: 1, hearts: 1, revived: true,
  }));
  await game.load();
  expect(game.id).toBe(4000);
  expect(game.motion).toBe(false);
  expect(game.records.get(6)).toBe(550);
  expect(game.left).toBe(240);
  expect(game.run.hearts).toBe(3);
  expect(game.run.hintsUsed).toBe(0);
});

it('keeps a hint magnified and restores full view on back without losing a move', async () => {
  await game.enter(4000);
  game.setZoom(true);
  const view = game.viewport;
  game.reveal();
  expect(game.viewport).toBeGreaterThan(view);
  expect(game.zoomed).toBe(true);
  expect(game.run.focus).toBe(0);
  expect(game.close()).toBe(true);
  expect(game.zoomed).toBe(false);
  tap(game.run.focus);
  expect(game.left).toBe(239);
  expect(game.run.hearts).toBe(3);
});


it('derives feedback from moves, ignores inspection, and persists separate reaction toggles', async () => {
  game.toggle('celebrations');
  game.toggle('companion');
  for (let count = 0; count < 3; count++) {
    const gone = new Set(game.run.gone);
    tap(game.board.paths.find(path => !gone.has(path.id) && !obstacle(path, gone))!.id);
  }
  expect(game.reactions.combo).toBe(3);
  expect(game.reactions.cue?.text).toBe('Nice Combo!');
  expect(Audio.playCelebration).not.toHaveBeenCalled();
  tap(12, 'hold');
  expect(game.reactions.combo).toBe(3);
  const second = new Session();
  await second.load();
  expect(second.companion).toBe(false);
  expect(second.celebrations).toBe(false);
  expect(second.reactions.combo).toBe(3);
  expect(second.reactions.cue).toBeNull();
  await game.enter(6, true);
  expect(game.reactions.combo).toBe(0);
  expect(game.intro).toBe(true);
  await game.enter(7);
  expect(game.id).toBe(6);
  await game.enter(5);
  expect(game.id).toBe(5);
  expect(game.reactions.combo).toBe(0);
});

it('pauses reaction time in the background and unsubscribes on disposal', async () => {
  const listener = jest.spyOn(AppState, 'addEventListener');
  // The RN mock has already observed the primary session installed by beforeEach.
  // Capture only the subscription of the session whose clock is under test.
  const index = listener.mock.calls.length;
  const remove = jest.fn();
  listener.mockReturnValueOnce({remove});
  const extra = new Session();
  const disconnect = extra.connect();
  await extra.enter(1);
  const change = listener.mock.calls[index][1] as (status: 'background' | 'active') => void;
  jest.advanceTimersByTime(1000);
  change('background');
  expect(extra.playable).toBe(false);
  expect(extra.birdActive).toBe(false);
  jest.advanceTimersByTime(8300);
  change('active');
  expect(extra.playable).toBe(true);
  expect(extra.birdActive).toBe(true);
  expect(extra.reactions.save().elapsed).toBe(1000);
  disconnect();
  expect(remove).toHaveBeenCalledTimes(1);
  listener.mockRestore();
});

it('accepts a rapid streak, preserves it over a level switch and clears it on an actual blocked tap', async () => {
  for (let count = 0; count < 5; count++) {
    const gone = new Set(game.run.gone);
    tap(game.board.paths.find(path => !gone.has(path.id) && !obstacle(path, gone))!.id);
  }
  expect(game.reactions.combo).toBe(5);
  expect(game.reactions.cue?.text).toBe('Amazing Combo!');
  expect(game.birdAction).toBe('dance');
  expect(Audio.playCelebration).toHaveBeenCalledWith('combo_five');
  await game.enter(4000);
  expect(game.reactions.combo).toBe(0);
  await game.enter(6);
  expect(game.reactions.combo).toBe(5);
  expect(game.reactions.cue).toBeNull();
  const gone = new Set(game.run.gone);
  const blocked = game.board.paths.find(path => !gone.has(path.id) && obstacle(path, gone))!.id;
  expect(game.birdAction).toBe('idle');
  const signal = game.birdSignal;
  tap(blocked);
  tap(blocked);
  expect(game.birdAction).toBe('shock');
  expect(game.birdSignal).toBe(signal + 1);
  expect(game.reactions.combo).toBe(0);
  expect(game.run.hearts).toBe(2);
  expect(Audio.playBlocked).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1200);
  tap(blocked);
  expect(game.reactions.cue?.mood).toBe('encouraging');
  expect(game.run.hearts).toBe(1);
});

it('bypasses motion while keeping the win accessible and charges no extra moves for hints', async () => {
  game.toggle('motion');
  await game.enter(1, true);
  expect(game.intro).toBe(false);
  game.reveal();
  while (game.left > 0) {
    const gone = new Set(game.run.gone);
    const exit = game.board.paths.find(path => !gone.has(path.id) && !obstacle(path, gone))!;
    tap(exit.id);
    if (game.run.hearts !== 3) throw Error('unexpected collision');
  }
  jest.advanceTimersByTime(150);
  expect(game.panel).toBe('won');
  expect(game.reactions.result?.moves).toBe(4);
  expect(game.reactions.result?.stars).toBe(3);
  await game.enter(2);
  expect(game.reactions.result).toBeNull();
  expect(game.reactions.cue).toBeNull();
  expect(game.left).toBe(41);
});

it('starts at Home and never counts menus as playing time, including nested back presses', async () => {
  await AsyncStorage.clear();
  const fresh = new Session();
  await fresh.load();
  expect(fresh.panel).toBe('home');
  expect(fresh.close()).toBe(false);
  expect(fresh.current).toBe(1);
  expect(fresh.profile).toEqual({name: 'SkyDash', avatar: 'Bird'});
  fresh.open('options');
  fresh.open('rank');
  fresh.open('profile');
  jest.advanceTimersByTime(30000);
  await fresh.setProfile({name: '  Sky  Fox  ', avatar: 'Fox'});
  expect(fresh.panel).toBe('rank');
  expect(fresh.profile).toEqual({name: 'Sky Fox', avatar: 'Fox'});
  fresh.close();
  expect(fresh.panel).toBe('options');
  fresh.close();
  expect(fresh.panel).toBe('home');
  expect(fresh.reactions.save().elapsed).toBe(0);
  const reopened = new Session();
  await reopened.load();
  expect(reopened.profile).toEqual(fresh.profile);
  expect(reopened.named).toBe(true);
  expect(reopened.score).toBe(fresh.score);
});

it('rejects all future entry routes even when settings point at a locked board', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(key + 'settings', JSON.stringify({last: 4000}));
  await game.load();
  expect(game.id).toBe(1);
  game.open('levels');
  for (const id of [0, 1.5, 2, 6, 4000, 4001]) {
    await game.enter(id, true);
    expect(game.id).toBe(1);
    expect(game.panel).toBe('levels');
  }
  await game.enter(1);
  const wrong = game.board.paths.find(p => obstacle(p, new Set()))!;
  tap(wrong.id);
  while (game.left) {
    const gone = new Set(game.run.gone);
    tap(game.board.paths.find(p => !gone.has(p.id) && !obstacle(p, gone))!.id);
  }
  jest.advanceTimersByTime(2500);
  expect(game.current).toBe(2);
  expect(game.starsFor(1)).toBe(2);
  expect(game.canEnter(2)).toBe(true);
  expect(game.canEnter(3)).toBe(false);
  game.close();
  expect(game.continueId).toBe(2);
  await game.load();
  expect(game.current).toBe(2);
  expect(game.starsFor(1)).toBe(2);
  await game.enter(1);
  while (game.left) {
    const gone = new Set(game.run.gone);
    tap(game.board.paths.find(p => !gone.has(p.id) && !obstacle(p, gone))!.id);
  }
  jest.advanceTimersByTime(2500);
  expect(game.current).toBe(2);
  expect(game.starsFor(1)).toBe(3);
  expect(game.records.size).toBe(1);
});

it('keeps old clears replayable, recovers stars and never skips unfinished levels', async () => {
  await AsyncStorage.setItem(key + 'scores', JSON.stringify({1: 585, 2: 460, 6: 745, 4000: 40}));
  await game.load();
  expect([1, 2, 6, 4000].map(id => game.starsFor(id))).toEqual([3, 2, 1, 1]);
  expect(game.current).toBe(3);
  expect(game.canEnter(6)).toBe(true);
  expect(game.canEnter(7)).toBe(false);
  await game.enter(6);
  tap(0);
  game.open('home');
  expect(game.continueId).toBe(6);
  await game.enter(game.continueId);
  expect(game.run.gone).toEqual([0]);
  expect(game.current).toBe(3);
});

it('stops at 4000 after the whole campaign and validates saved avatar identifiers', async () => {
  const scores = Object.fromEntries(Array.from({length: 4000}, (_, i) => [i + 1, 225]));
  await AsyncStorage.setItem(key + 'scores', JSON.stringify(scores));
  await AsyncStorage.setItem(key + 'profile', '{"name":"  ","avatar":"not a preset"}');
  await game.load();
  expect(game.current).toBe(4000);
  expect(game.profile).toEqual({name: 'SkyDash', avatar: 'Bird'});
  expect(game.canEnter(4001)).toBe(false);
});
