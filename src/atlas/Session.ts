import AsyncStorage from '@react-native-async-storage/async-storage';
import {AccessibilityInfo, AppState, DeviceEventEmitter} from 'react-native';
import {GameReactionManager} from './GameReactionManager';
import type {RunStats} from './GameReactionManager';
import {Ads} from '../ads/AdService';
import {Audio} from '../audio/AudioService';
import {Haptics} from '../haptics/HapticService';
import type {BirdAction} from './Bird';
import {SaveStore} from '../storage/SaveStore';
import {defaultProfile, readProfile} from './profile';
import type {Profile} from './profile';
import {layout, TOTAL} from './catalog';
import {decode, fresh, hint, move, obstacle, pick, restore} from './engine';
import type {Attempt, Board} from './engine';

const ROOT = 'arrow-escape/atlas/v1/';
const valid = (id: number) => Number.isInteger(id) && id >= 1 && id <= TOTAL;
// Keep scores and preferences on upgrade. Older path IDs refer to different arrows.
const start = (id: number) => ROOT + (id === 1 ? 'attempt/tutorial/' : 'attempt/dense/') + id;
const freeHints = (id: number) => id <= 10 ? 3 : 1;
export const HINT_REWARD = 2;
type Panel = 'home' | 'profile' | 'play' | 'levels' | 'options' | 'restart' | 'won' | 'failed' | 'hint' | 'rank';
export type Option = 'musicEnabled' | 'soundEnabled' | 'vibrationEnabled' | 'nightBoard' | 'motion' | 'companion' | 'celebrations';
type Saved = Attempt & {stats?: RunStats; hintsLeft?: number};
type Settings = {last: number; motion: boolean; companion: boolean; celebrations: boolean};

interface Input {
  action: 'hold' | 'tap' | 'zoom' | 'settled';
  session: number;
  x: number;
  y: number;
  radius: number;
  zoomed: boolean;
}

async function read<T>(key: string): Promise<T | null> {
  try {
    const value = await AsyncStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

/** Events commit synchronously here. A second tap sees the new occupancy even
 * when React combines two renders or a previous arrow is still on screen. */
export class Session {
  id = 1;
  serial = 0;
  board: Board = decode(layout(1));
  run: Attempt = fresh();
  hintsLeft = freeHints(1);
  records = new Map<number, number>();
  score = 0;
  profile = defaultProfile;
  named = false;
  panel: Panel = 'home';
  private history: Panel[] = [];
  private bestStars = new Map<number, number>();
  private firstOpen = 1;

  // A sparse pre-3.3 score remains replayable, but cannot unlock the whole gap.
  private advance() {
    while (this.firstOpen < TOTAL && this.records.has(this.firstOpen)) this.firstOpen++;
  }
  canEnter(id: number) {
    return valid(id) && (id <= this.firstOpen || this.records.has(id));
  }
  get current() { return this.firstOpen; }
  get continueId() {
    const midReplay = this.run.gone.length || this.run.hearts < 3 || this.run.hintsUsed;
    return this.left && this.run.hearts && midReplay && this.canEnter(this.id) ? this.id : this.current;
  }
  get fromHome() {
    return this.panel === 'home' || this.history[0] === 'home';
  }
  starsFor(id: number) {
    const score = this.records.get(id);
    if (!score) return 0;
    const saved = this.bestStars.get(id);
    if (saved) return saved;
    // 3.1–3.2 stored points only. Subtract the arrow base to recover
    // the hearts bonus with or without the 50 point no-hint bonus.
    // Keep the inferred stars of the original 36-arrow opener after upgrading.
    const count = id === 1 && score >= 360 ? 36 : layout(id)[4].split('.').length;
    const bonus = score - count * 10;
    return bonus === 175 || bonus === 225 ? 3 : bonus === 50 || bonus === 100 ? 2 : 1;
  }
  async setProfile(value: Profile) {
    if (this.busy || this.panel !== 'profile') return;
    const profile = readProfile(value);
    this.busy = true;
    this.notify('');
    this.redraw();
    try {
      await AsyncStorage.setItem(ROOT + 'profile', JSON.stringify(profile));
      if (this.disposed) return;
      this.profile = profile;
      this.named = true;
      this.busy = false;
      this.close();
    } catch {
      this.busy = false;
      if (!this.disposed) {
        this.notify('Could not save your profile. Please try again.', 3500);
        this.redraw();
      }
    }
  }
  readonly reactions = new GameReactionManager();
  companion = true;
  birdAction: BirdAction = 'idle';
  birdSignal = 0;
  get birdActive() {
    return this.active && !this.loading && !this.busy && (this.panel === 'home' || this.panel === 'play');
  }
  private reactBird(action: BirdAction) {
    this.birdAction = action;
    this.birdSignal++;
  }
  celebrations = true;
  celebrating = false;
  intro = false;
  private animate = true;
  private reduced = false;
  private active = true;
  get motion() { return this.animate && !this.reduced; }
  ruler = false;
  inspect = -1;
  viewport = 0;
  zoomed = false;
  bump = 0;
  stop = 0;
  message = '';
  busy = false;
  ready = false;
  private tick = 0;
  private listeners = new Set<() => void>();
  private finishTimer?: ReturnType<typeof setTimeout>;
  private messageTimer?: ReturnType<typeof setTimeout>;
  private debounceUntil = 0;
  private request = 0;
  private pending = new Map<number, Saved>();
  private disposed = false;
  private loading = false;

  get left() {
    return this.board.paths.length - this.run.gone.length;
  }
  get playable() {
    return this.ready && this.active && this.panel === 'play' && !this.loading && !this.busy && this.left > 0 && this.run.hearts > 0;
  }
  get canReward() {
    return Ads.enabled;
  }
  get tutorialFocus() {
    // The four tutorial paths are ordered from the only open exit inward.
    return this.id === 1 && this.left >= 3 && !this.ruler ? this.run.gone.length : -1;
  }
  get guidance() {
    if (this.panel !== 'play') return '';
    if (this.message || this.id !== 1 || !this.left || !this.run.hearts) return this.message;
    if (this.inspect >= 0) {
      return obstacle(this.board.paths[this.inspect], new Set(this.run.gone))
        ? 'Red means the path is blocked' : 'Clear path! Tap the blue arrow';
    }
    if (this.run.focus >= 0) return 'Tap the blue arrow';
    switch (this.left) {
      case 4: return 'Tap the blue arrow to let it out';
      case 3: return 'Now the way is clear. Tap the blue arrow';
      case 2: return 'Which arrow has a clear path?';
      default: return 'One left! Tap it to finish';
    }
  }

  snapshot = () => this.tick;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private redraw() {
    this.tick++;
    this.listeners.forEach(emit => emit());
  }

  connect() {
    this.disposed = false;
    this.active = AppState.currentState !== 'background';
    const sub = DeviceEventEmitter.addListener('ArrowSurfaceInput', this.input);
    const state = AppState.addEventListener('change', status => this.visibility(status === 'active'));
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', flag => {
      this.reduced = flag;
      if (flag) this.intro = false;
      this.redraw();
    });
    return () => {
      this.disposed = true;
      sub.remove();
      state?.remove();
      motion?.remove();
      this.reactions.pause();
      this.request++;
      clearTimeout(this.finishTimer);
      clearTimeout(this.messageTimer);
      Audio.stopMusic();
      Audio.duckMusic(false);
    };
  }

  private visibility(active: boolean) {
    if (this.disposed || this.active === active) return;
    this.active = active;
    if (!this.ready) return;
    if (!active) {
      this.intro = false;
      this.reactions.pause();
      clearTimeout(this.finishTimer);
      this.celebrating = false;
      if (this.panel === 'play' && this.left && this.run.hearts) this.saveRun();
    } else if (this.panel === 'play') {
      if (this.playable) this.reactions.resume();
      else if (!this.left || !this.run.hearts) {
        this.panel = this.left ? 'failed' : 'won';
        Audio.duckMusic(false);
      }
    }
    this.redraw();
  }

  async load() {
    const [settings, meta, records, reduced, profile, stars] = await Promise.all([
      SaveStore.load(),
      read<Settings>(ROOT + 'settings'),
      read<Record<string, number>>(ROOT + 'scores'),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
      read<Profile>(ROOT + 'profile'),
      read<Record<string, number>>(ROOT + 'stars'),
    ]);
    if (this.disposed) {
      return;
    }
    this.score = settings.bestScore;
    this.records.clear();
    for (const [key, points] of Object.entries(records || {})) {
      if (valid(+key) && Number.isSafeInteger(points) && points > 0 && points < 100000) {
        this.records.set(+key, points);
        this.score += points;
      }
    }
    this.profile = readProfile(profile);
    this.named = !!profile;
    this.bestStars.clear();
    for (const [key, value] of Object.entries(stars || {})) {
      if (this.records.has(+key) && [1, 2, 3].includes(value)) this.bestStars.set(+key, value);
    }
    this.firstOpen = 1;
    this.advance();
    this.reduced = reduced;
    this.animate = meta?.motion !== false;
    this.companion = meta?.companion !== false;
    this.celebrations = typeof meta?.celebrations === 'boolean' ? meta.celebrations : settings.soundEnabled;
    // Restore an eligible attempt for Continue. Menus never start the puzzle clock.
    await this.enter(meta && this.canEnter(meta.last) ? meta.last : this.current, false, true);
    if (!this.disposed) {
      Audio.preload().then(() => {
        if (!this.disposed) {
          Audio.startMusic();
        }
      }).catch(() => {});
    }
  }

  private persist(key: string, value: unknown) {
    const op = value === null ? AsyncStorage.removeItem(key)
      : AsyncStorage.setItem(key, JSON.stringify(value));
    op.catch(() => {
      if (!this.disposed) {
        this.notify('Storage full or unavailable. Progress may not save.');
        this.redraw();
      }
    });
  }
  private saveMeta() {
    this.persist(ROOT + 'settings', {
      last: this.id, motion: this.animate, companion: this.companion, celebrations: this.celebrations,
    });
  }
  private saveRun() {
    const run = this.left && this.run.hearts ? {...this.run, hintsLeft: this.hintsLeft, stats: this.reactions.save()} : null;
    this.pending.set(this.id, run ?? fresh());
    this.persist(start(this.id), run);
  }
  private complete() {
    const points = this.board.paths.length * 10 + this.run.hearts * 25 +
      (this.run.hintsUsed === 0 ? 50 : 0) + (this.run.hearts === 3 ? 100 : 0);
    const previous = this.records.get(this.id) ?? 0;
    const stars = this.starsFor(this.id);
    if (points > previous) {
      this.records.set(this.id, points);
      this.score += points - previous;
      this.persist(ROOT + 'scores', Object.fromEntries(this.records));
    }
    this.advance();
    const result = this.reactions.finish(previous, points, this.records.size);
    if (result && result.stars > stars) {
      this.bestStars.set(this.id, result.stars);
      this.persist(ROOT + 'stars', Object.fromEntries(this.bestStars));
    }
  }
  // Native completion is emitted after the last moving tail leaves the surface.
  // The timeout covers view loss or a dropped bridge event.
  private celebrate() {
    if (this.disposed || !this.active || this.left || this.celebrating || this.panel !== 'play') return;
    clearTimeout(this.finishTimer);
    this.celebrating = true;
    this.reactBird('win');
    if (this.celebrations) {
      Audio.duckMusic(true);
      Audio.playCelebration('level_complete');
    }
    Haptics.medium();
    this.redraw();
    this.finishTimer = setTimeout(() => {
      this.celebrating = false;
      this.panel = 'won';
      this.redraw();
      const result = this.reactions.result;
      if (this.celebrations && result && (result.best || result.badges.length)) {
        Audio.playCelebration('reward');
      }
      Audio.duckMusic(false);
    }, this.motion ? 1120 : 80);
  }

  private notify(message: string, duration = 1500) {
    clearTimeout(this.messageTimer);
    if (message) this.reactions.cue = null;
    this.message = message;
    if (message && duration) {
      this.messageTimer = setTimeout(() => {
        this.message = '';
        this.redraw();
      }, duration);
    }
  }

  async enter(id: number, restart = false, launch = false) {
    if (this.busy || this.loading || !this.canEnter(id)) {
      return;
    }
    if (this.playable && this.ready) {
      this.reactions.pause();
      if (!restart && (this.run.gone.length || this.run.hearts < 3 || this.run.hintsUsed)) this.saveRun();
    }
    const token = ++this.request;
    this.loading = true;
    clearTimeout(this.finishTimer);
    const board = decode(layout(id));
    const raw = restart ? null : this.pending.get(id) ?? await read<Saved>(start(id));
    if (this.request !== token || this.disposed) {
      return;
    }
    this.id = id;
    this.board = board;
    this.run = restore(board, raw);
    const validStats = raw && raw.gone?.length === this.run.gone.length && raw.hearts === this.run.hearts;
    // Keep the remaining balance separate from usage for scoring. Older saves
    // recorded usage only. An ad always starts at zero and cannot stack.
    const balance = validStats ? raw?.hintsLeft : undefined;
    this.hintsLeft = typeof balance === 'number' && Number.isInteger(balance) &&
      balance >= 0 && balance <= Math.max(freeHints(id), HINT_REWARD)
      ? balance : Math.max(0, freeHints(id) - this.run.hintsUsed);
    this.reactions.reset(id, board.paths.length, this.run, validStats ? raw?.stats : undefined);
    if (this.active && !launch) this.reactions.resume();
    this.intro = !launch && this.motion && !this.run.gone.length && !this.run.hintsUsed && this.run.hearts === 3;
    this.celebrating = false;
    this.serial++;
    this.reactBird('idle');
    this.debounceUntil = 0;
    this.inspect = -1;
    this.bump = this.stop = 0;
    this.ruler = this.zoomed = false;
    this.history = [];
    this.panel = launch ? 'home' : 'play';
    this.notify('');
    this.loading = false;
    this.ready = true;
    this.redraw();
    if (restart) {
      this.pending.delete(id);
      this.persist(start(id), null);
    }
    this.saveMeta();
  }

  open(panel: Panel) {
    if (this.busy || this.loading || (this.panel === 'play' && !this.playable)) {
      return;
    }
    this.notify('');
    this.ruler = false;
    if (panel === 'levels' || panel === 'rank' || panel === 'home' || panel === 'profile') {
      // These screens unmount the surface and its native viewport.
      this.zoomed = false;
    }
    this.intro = false;
    if (this.panel === 'play') {
      this.reactions.pause();
      if (this.run.gone.length || this.run.hintsUsed || this.run.hearts < 3) this.saveRun();
    }
    if (panel === 'home' || panel === 'play') {
      this.history = [];
    } else if (panel !== this.panel) {
      this.history.push(this.panel);
    }
    this.panel = panel;
    if (this.playable) this.reactions.resume();
    this.redraw();
  }
  close = () => {
    if (this.busy || this.loading) {
      return true;
    }
    if (this.panel === 'home') return false;
    if (this.panel === 'play' && (this.ruler || this.inspect >= 0 || this.zoomed)) {
      this.ruler = false;
      this.inspect = -1;
      this.notify('');
      this.setZoom(false);
      return true;
    }
    if (this.panel === 'play' || this.panel === 'won' || this.panel === 'failed') {
      this.open('home');
    } else {
      this.notify('');
      this.panel = this.history.pop() ?? 'home';
      if (this.playable) this.reactions.resume();
      this.redraw();
    }
    return true;
  };
  toggle(key: Option) {
    if (key === 'motion' || key === 'companion' || key === 'celebrations') {
      if (key === 'motion') {
        if (this.reduced) this.notify('Animations are disabled by Android.');
        else this.animate = !this.animate;
      } else {
        this[key] = !this[key];
      }
      this.saveMeta();
    } else {
      SaveStore.update({[key]: !SaveStore.data[key]});
      Audio.applySettings();
      Audio.playClick();
    }
    this.redraw();
  }
  setZoom(zoomed: boolean) {
    this.intro = false;
    this.viewport++;
    this.zoomed = zoomed;
    this.redraw();
  }
  measure() {
    if (!this.playable) {
      return;
    }
    this.inspect = -1;
    this.intro = false;
    this.ruler = !this.ruler;
    this.notify(this.ruler ? 'Tap an arrow to check its path' : '', 0);
    this.redraw();
  }

  private input = (e: Input) => {
    if (this.serial !== e.session) return;
    if (e.action === 'settled') {
      this.celebrate();
      return;
    }
    if (!this.playable) return;
    this.intro = false;
    if (e.action === 'zoom') {
      this.zoomed = e.zoomed;
      this.redraw();
      return;
    }
    const removed = new Set(this.run.gone);
    const id = pick(this.board, removed, e.x, e.y, e.radius);
    if (id < 0) {
      this.inspect = -1;
      this.redraw();
      return;
    }
    const stop = obstacle(this.board.paths[id], removed);
    if (this.ruler || e.action === 'hold') {
      this.ruler = false;
      this.inspect = id;
      this.notify(stop ? 'Blocked ahead' : 'Clear path', 1200);
      this.redraw();
      Haptics.selection();
      return;
    }
    // Suppress a repeated collision while its spring-back is visible.
    if (stop && id === this.run.bad && Date.now() < this.debounceUntil) {
      return;
    }
    this.notify('');
    this.inspect = -1;
    this.run = move(this.board, this.run, id);
    if (stop) {
      if (this.id === 1 && this.run.hearts) this.notify('Blocked! Clear the arrow in front first', 1700);
      this.stop = stop;
      this.bump++;
      this.debounceUntil = Date.now() + Math.min(435, Math.max(270, 250 + stop * 13));
    }
    const cue = this.reactions.committed(this.run, id);
    const streak = cue?.kind === 'combo' || cue?.kind === 'achievement' || this.reactions.combo === 3;
    this.reactBird(stop ? 'shock' : streak ? 'dance' : cue?.kind === 'milestone' ? 'hop' : 'flap');
    if (!this.left) this.complete();
    if (!this.run.hearts) this.reactions.pause();
    this.redraw();
    if (stop) {
      Audio.playBlocked();
      Haptics.medium();
    } else {
      Audio.playArrowMove(this.board.paths[id].points.length);
      Haptics.light();
    }
    if (this.celebrations && cue?.sound && cue.kind !== 'complete') Audio.playCelebration(cue.sound);
    this.saveRun();
    if (!this.left) {
      this.finishTimer = setTimeout(() => this.celebrate(), this.motion ? 940 : 10);
    } else if (!this.run.hearts) {
      this.finishTimer = setTimeout(() => {
        this.panel = 'failed';
        Audio.play('game_over');
        this.redraw();
      }, this.motion ? 450 : 35);
    }
  };

  reveal() {
    if (!this.playable) return;
    if (!this.hintsLeft) {
      this.open('hint');
      return;
    }
    this.ruler = false;
    this.inspect = -1;
    // Re-centering an existing suggestion or a free tutorial guide costs nothing.
    if (this.tutorialFocus < 0 && this.run.focus < 0) {
      const next = hint(this.board, this.run);
      if (next === this.run) return;
      this.run = next;
      this.hintsLeft--;
      this.saveRun();
    }
    this.notify('Tap the blue arrow');
    this.setZoom(this.zoomed);
    Audio.play('hint');
  }

  async reward() {
    const life = this.panel === 'failed';
    if (this.busy || this.disposed || !this.canReward || !this.left ||
        (life ? this.run.hearts !== 0 : this.panel !== 'hint' || this.hintsLeft !== 0 || !this.run.hearts)) {
      return;
    }
    const token = this.request;
    this.busy = true;
    this.notify('');
    this.redraw();
    try {
      const earned = await Ads.showRewarded(life ? 'extra-life' : 'extra-hint');
      if (this.disposed || token !== this.request) return;
      if (!earned) {
        this.notify('The ad closed before the reward was earned.', 3000);
        return;
      }
      if (life) {
        this.run = {...this.run, hearts: 1, revives: this.run.revives + 1};
        this.debounceUntil = 0;
      } else {
        // Credit both hints before returning to play. The player chooses when to use them.
        this.hintsLeft = HINT_REWARD;
      }
      this.history = [];
      this.panel = 'play';
      if (this.active) this.reactions.resume();
      this.saveRun();
      this.reactBird('hop');
      this.notify(life ? '+1 heart' : '+' + HINT_REWARD + ' hints');
    } catch {
      if (!this.disposed && token === this.request) this.notify('No ad available right now. Try again later.', 3200);
    } finally {
      this.busy = false;
      if (!this.disposed) this.redraw();
    }
  }
  async privacy() {
    if (this.busy) {
      return;
    }
    this.busy = true;
    this.redraw();
    try {
      await Ads.showPrivacyOptions();
    } catch {
      this.notify('Ad privacy options are unavailable right now.', 3200);
    } finally {
      this.busy = false;
      this.redraw();
    }
  }
}
