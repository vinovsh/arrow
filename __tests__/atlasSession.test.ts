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

let game: Session;
let dispose: () => void;
const reward = Ads.showRewarded as jest.Mock;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  reward.mockReset();
  await AsyncStorage.clear();
  game = new Session();
  dispose = game.connect();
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

it('continues exactly once after an earned heart and always offers a free replay', async () => {
  tap(0);
  lose();
  reward.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await game.reward();
  expect(game.panel).toBe('failed');
  expect(game.run.hearts).toBe(0);
  await game.reward();
  expect(game.panel).toBe('play');
  expect(game.run.hearts).toBe(1);
  expect(game.run.gone).toEqual([0]);
  tap(2);
  jest.advanceTimersByTime(650);
  await game.reward();
  expect(reward).toHaveBeenCalledTimes(2);
  await game.enter(6, true);
  expect(game.run.hearts).toBe(3);
  expect(game.run.gone).toEqual([]);
});

it('prompts before a rewarded hint and keeps play available when a video fails', async () => {
  for (let i = 0; i < 2; i++) {
    game.reveal();
    tap(game.run.focus);
  }
  game.reveal();
  expect(game.panel).toBe('hint');
  expect(reward).not.toHaveBeenCalled();
  reward.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(true);
  await game.reward();
  expect(game.run.hintsUsed).toBe(2);
  expect(game.busy).toBe(false);
  game.close();
  expect(game.playable).toBe(true);
  game.reveal();
  await game.reward();
  expect(game.run.hintsUsed).toBe(3);
  expect(game.run.focus).toBeGreaterThanOrEqual(0);
  expect(reward).toHaveBeenCalledWith('extra-hint');
});

it('keeps separate attempts across sessions and clears only the restarted one', async () => {
  tap(0);
  game.reveal();
  const previous = game.run;
  await game.enter(4000);
  tap(0);
  const second = new Session();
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
  expect(game.records.size).toBe(1);
});

it('preserves scores and settings but skips 3.0 arrow IDs on upgrade', async () => {
  const root = 'arrow-escape/atlas/v1/';
  await AsyncStorage.setItem(root + 'settings', JSON.stringify({last: 4000, motion: false}));
  await AsyncStorage.setItem(root + 'scores', JSON.stringify({6: 550}));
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
  jest.advanceTimersByTime(8300);
  change('active');
  expect(extra.playable).toBe(true);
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
  expect(Audio.playCelebration).toHaveBeenCalledWith('combo_five');
  await game.enter(4000);
  expect(game.reactions.combo).toBe(0);
  await game.enter(6);
  expect(game.reactions.combo).toBe(5);
  expect(game.reactions.cue).toBeNull();
  const gone = new Set(game.run.gone);
  const blocked = game.board.paths.find(path => !gone.has(path.id) && obstacle(path, gone))!.id;
  tap(blocked);
  tap(blocked);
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
  expect(game.reactions.result?.moves).toBe(36);
  expect(game.reactions.result?.stars).toBe(3);
  await game.enter(2);
  expect(game.reactions.result).toBeNull();
  expect(game.reactions.cue).toBeNull();
  expect(game.left).toBe(41);
});
