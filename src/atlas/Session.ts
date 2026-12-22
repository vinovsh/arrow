import AsyncStorage from '@react-native-async-storage/async-storage';
import {AccessibilityInfo, DeviceEventEmitter} from 'react-native';
import {Ads} from '../ads/AdService';
import {Audio} from '../audio/AudioService';
import {Haptics} from '../haptics/HapticService';
import {SaveStore} from '../storage/SaveStore';
import {layout, TOTAL} from './catalog';
import {decode, fresh, hint, move, obstacle, pick, restore} from './engine';
import type {Attempt, Board} from './engine';

const ROOT = 'arrow-escape/atlas/v1/';
const valid = (id: number) => Number.isInteger(id) && id >= 1 && id <= TOTAL;
// Keep scores and preferences on upgrade. Older path IDs refer to different arrows.
const start = (id: number) => ROOT + 'attempt/dense/' + id;
type Panel = 'play' | 'levels' | 'options' | 'restart' | 'won' | 'failed' | 'hint' | 'rank';
export type Option = 'musicEnabled' | 'soundEnabled' | 'vibrationEnabled' | 'nightBoard' | 'motion';

interface Input {
  action: 'hold' | 'tap' | 'zoom';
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
  records = new Map<number, number>();
  score = 0;
  panel: Panel = 'play';
  motion = true;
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
  private pending = new Map<number, Attempt>();
  private disposed = false;
  private loading = false;

  get left() {
    return this.board.paths.length - this.run.gone.length;
  }
  get playable() {
    return this.ready && this.panel === 'play' && !this.loading && !this.busy && this.left > 0 && this.run.hearts > 0;
  }
  get canReward() {
    return this.id >= 6 && Ads.enabled;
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
    const sub = DeviceEventEmitter.addListener('ArrowSurfaceInput', this.input);
    return () => {
      this.disposed = true;
      sub.remove();
      this.request++;
      clearTimeout(this.finishTimer);
      clearTimeout(this.messageTimer);
      Audio.stopMusic();
    };
  }

  async load() {
    const [settings, meta, records, reduced] = await Promise.all([
      SaveStore.load(),
      read<{last: number; motion: boolean}>(ROOT + 'settings'),
      read<Record<string, number>>(ROOT + 'scores'),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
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
    this.motion = typeof meta?.motion === 'boolean' ? meta.motion : !reduced;
    await this.enter(meta && valid(meta.last) ? meta.last : 1);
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
    this.persist(ROOT + 'settings', {last: this.id, motion: this.motion});
  }
  private saveRun() {
    const run = this.left && this.run.hearts ? this.run : null;
    this.pending.set(this.id, run ?? fresh());
    this.persist(start(this.id), run);
  }
  private complete() {
    const points = this.board.paths.length * 10 + this.run.hearts * 25 +
      (this.run.hintsUsed === 0 ? 50 : 0) + (this.run.hearts === 3 ? 100 : 0);
    const previous = this.records.get(this.id) ?? 0;
    if (points > previous) {
      this.records.set(this.id, points);
      this.score += points - previous;
      this.persist(ROOT + 'scores', Object.fromEntries(this.records));
    }
  }
  private notify(message: string, duration = 1500) {
    clearTimeout(this.messageTimer);
    this.message = message;
    if (message && duration) {
      this.messageTimer = setTimeout(() => {
        this.message = '';
        this.redraw();
      }, duration);
    }
  }

  async enter(id: number, restart = false) {
    if (this.busy || !valid(id)) {
      return;
    }
    const token = ++this.request;
    this.loading = true;
    clearTimeout(this.finishTimer);
    const board = decode(layout(id));
    const raw = restart ? null : this.pending.get(id) ?? await read<Attempt>(start(id));
    if (this.request !== token || this.disposed) {
      return;
    }
    this.id = id;
    this.board = board;
    this.run = restore(board, raw);
    this.serial++;
    this.debounceUntil = 0;
    this.inspect = -1;
    this.bump = this.stop = 0;
    this.ruler = this.zoomed = false;
    this.panel = 'play';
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
    if (panel === 'levels' || panel === 'rank') {
      // These screens unmount the surface and its native viewport.
      this.zoomed = false;
    }
    this.panel = panel;
    this.redraw();
  }
  close = () => {
    if (this.busy || this.loading) {
      return true;
    }
    switch (this.panel) {
      case 'play':
        if (this.ruler || this.inspect >= 0 || this.zoomed) {
          this.ruler = false;
          this.inspect = -1;
          this.notify('');
          this.setZoom(false);
          return true;
        }
        return false;
      case 'failed':
      case 'won':
        this.open('levels');
        break;
      case 'levels':
        this.open(!this.left ? 'won' : !this.run.hearts ? 'failed' : 'play');
        break;
      case 'rank':
      case 'restart':
        this.open('options');
        break;
      default:
        this.open('play');
    }
    return true;
  };
  toggle(key: Option) {
    if (key === 'motion') {
      this.motion = !this.motion;
      this.saveMeta();
    } else {
      SaveStore.update({[key]: !SaveStore.data[key]});
      Audio.applySettings();
      Audio.playClick();
    }
    this.redraw();
  }
  setZoom(zoomed: boolean) {
    this.viewport++;
    this.zoomed = zoomed;
    this.redraw();
  }
  measure() {
    if (!this.playable) {
      return;
    }
    this.inspect = -1;
    this.ruler = !this.ruler;
    this.notify(this.ruler ? 'Tap an arrow to check its path' : '', 0);
    this.redraw();
  }

  private input = (e: Input) => {
    if (!this.playable || this.serial !== e.session) {
      return;
    }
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
      this.stop = stop;
      this.bump++;
      this.debounceUntil = Date.now() + Math.min(435, Math.max(270, 250 + stop * 13));
    }
    this.redraw();
    if (stop) {
      Audio.playBlocked();
      Haptics.medium();
    } else {
      Audio.playArrowMove(this.board.paths[id].points.length);
      Haptics.light();
    }
    if (!this.left) {
      this.complete();
    }
    this.saveRun();
    if (!this.run.hearts || !this.left) {
      this.finishTimer = setTimeout(() => {
        this.panel = this.left ? 'failed' : 'won';
        Audio.play(this.left ? 'game_over' : 'level_complete');
        this.redraw();
      }, this.motion ? (this.left ? 450 : 540) : 35);
    }
  };

  reveal(earned = false) {
    if (!this.playable) {
      return;
    }
    if (this.run.focus < 0 && this.run.hintsUsed >= 2 && !earned) {
      if (this.canReward && this.run.hintsUsed === 2) {
        this.open('hint');
      } else {
        this.notify('Hold any arrow to inspect its route');
        this.redraw();
      }
      return;
    }
    this.run = hint(this.board, this.run, earned);
    this.ruler = false;
    this.inspect = -1;
    this.notify('Tap the blue arrow');
    // A hint at high magnification should bring the arrow into view at that scale.
    this.setZoom(this.zoomed);
    this.saveRun();
    Audio.play('hint');
  }

  async reward() {
    const life = this.panel === 'failed';
    if (this.busy || !this.canReward || (life ? this.run.revived : this.panel !== 'hint' || this.run.hintsUsed !== 2)) {
      return;
    }
    this.busy = true;
    this.notify('');
    this.redraw();
    try {
      const earned = await Ads.showRewarded(life ? 'extra-life' : 'extra-hint');
      if (this.disposed) {
        return;
      }
      if (!earned) {
        this.notify('The ad closed before the reward was earned.');
      } else {
        this.busy = false;
        this.panel = 'play';
        if (life) {
          this.run = {...this.run, hearts: 1, revived: true};
          this.saveRun();
        } else {
          this.reveal(true);
        }
      }
    } catch {
      this.notify('No ad available right now. Try again later.', 3200);
    } finally {
      this.busy = false;
      this.redraw();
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
