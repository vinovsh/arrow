import {AppState, Platform} from 'react-native';
import type {NativeEventSubscription} from 'react-native';
import Sound from 'react-native-sound';
import {SaveStore} from '../storage/SaveStore';

/**
 * §14 — audio. react-native-sound, not Expo AV: nothing `expo-*` may enter the
 * dependency graph (§18).
 *
 * The interesting constraint is polyphony. A fast clear-out on a 90-arrow board fires
 * `arrow_move` dozens of times in a couple of seconds, and unthrottled that reads as
 * a buzz rather than as a run of satisfying taps. So voices are capped at four with
 * oldest-stolen, and any one effect refuses to retrigger inside 45ms.
 */
export type CelebrationSound = 'combo_three' | 'combo_five' | 'combo_eight' | 'combo_ten'
  | 'combo_fifteen' | 'glint' | 'halfway' | 'reward' | 'level_complete';

export type SoundName =
  | 'chirp'
  | 'ui_click'
  | 'arrow_move'
  | 'arrow_blocked'
  | 'hint'
  | 'star_1'
  | 'star_2'
  | 'star_3'
  | 'score_tick'
  | CelebrationSound
  | 'life_lost'
  | 'game_over';

const FILES: Record<SoundName, string> = {
  combo_three: 'combo_three.m4a', combo_five: 'combo_five.m4a', combo_eight: 'combo_eight.m4a',
  combo_ten: 'combo_ten.m4a', combo_fifteen: 'combo_fifteen.m4a',
  glint: 'glint.m4a', halfway: 'halfway.m4a', reward: 'reward.m4a',
  chirp: 'chirp.m4a',
  ui_click: 'ui_click.m4a',
  arrow_move: 'arrow_move.m4a',
  arrow_blocked: 'arrow_blocked.m4a',
  hint: 'hint.m4a',
  star_1: 'star_1.m4a',
  star_2: 'star_2.m4a',
  star_3: 'star_3.m4a',
  score_tick: 'score_tick.m4a',
  level_complete: 'level_complete.m4a',
  life_lost: 'life_lost.m4a',
  game_over: 'game_over.m4a',
};

const MUSIC_FILE = 'ambient_loop.m4a';

export const MAX_VOICES = 4;
export const MIN_RETRIGGER_MS = 45;
// The new mix sits above the old 0.13 floor and ducks by 6 dB on victory.
const MUSIC_VOLUME = 0.36;
const MUSIC_DUCKED_VOLUME = 0.18;
/** −8dB relative to a move, so blocked reads as information rather than a buzzer. */
const BLOCKED_VOLUME = 0.4;
/** UI clicks sit well under the game sounds — about −9dB. */
const CLICK_VOLUME = 0.35;

interface Voice {
  sound: Sound;
  startedAt: number;
}

class AudioServiceImpl {
  private pool = new Map<SoundName, Sound[]>();
  private playing: Voice[] = [];
  private lastPlayedAt = new Map<SoundName, number>();
  private music: Sound | null = null;
  private ready = false;
  private foreground = true;
  private ducked = false;
  private epoch = 0;
  private loading: Promise<void> | null = null;
  private appState: NativeEventSubscription | null = null;

  /** §5.1 — preloaded during the splash animation, alongside packs and save data. */
  preload(): Promise<void> {
    if (this.ready) {
      return Promise.resolve();
    }
    // Shared, so a second caller joins the load in progress instead of starting
    // another one and doubling every decoder.
    this.loading ??= (async () => {
      this.foreground = AppState.currentState !== 'background';
      // react-native-sound maps 'Ambient' to STREAM_NOTIFICATION on Android, which
      // put every effect and the music on the notification volume — silenced in
      // silent mode and not on the media volume the player's keys control. 'Playback'
      // is STREAM_MUSIC there. iOS keeps 'Ambient', which honours the mute switch.
      // Both mix with others, so the game never takes audio focus from anything.
      Sound.setCategory(
        Platform.OS === 'android' ? 'Playback' : 'Ambient',
        true,
      );
      const names = Object.keys(FILES) as SoundName[];
      await Promise.all(names.map(name => this.loadOne(name)));
      await this.loadMusic();
      this.watchAppState();
      this.ready = true;
    })();
    return this.loading;
  }

  private loadOne(name: SoundName): Promise<void> {
    return new Promise(resolve => {
      // Only fast moves need two voices. Share one decoder per less frequent cue.
      const copies: Sound[] = [];
      const count = name === 'arrow_move' || name === 'arrow_blocked' ? 2 : 1;
      let pending = count;
      const done = (): void => {
        if (--pending === 0) {
          this.pool.set(name, copies);
          resolve();
        }
      };
      for (let i = 0; i < count; i++) {
        const sound: Sound = new Sound(
          FILES[name],
          Sound.MAIN_BUNDLE,
          error => {
            if (!error) {
              copies.push(sound);
            }
            done();
          },
        );
      }
    });
  }

  private loadMusic(): Promise<void> {
    return new Promise(resolve => {
      const music: Sound = new Sound(MUSIC_FILE, Sound.MAIN_BUNDLE, error => {
        if (!error) {
          music.setNumberOfLoops(-1);
          music.setVolume(MUSIC_VOLUME);
          this.music = music;
        }
        resolve();
      });
    });
  }

  private reap(now: number): void {
    this.playing = this.playing.filter(voice => voice.sound.isPlaying());
    while (this.playing.length >= MAX_VOICES) {
      const oldest = this.playing.shift();
      oldest?.sound.stop();
    }
    void now;
  }

  /**
   * @param rate playback rate, used to pitch-vary `arrow_move` by path length (§9.2).
   */
  play(name: SoundName, rate = 1, volume = 1, celebration = false): void {
    if (!this.foreground || (!celebration && !SaveStore.data.soundEnabled)) {
      return;
    }
    const now = Date.now();
    if (now - (this.lastPlayedAt.get(name) ?? 0) < MIN_RETRIGGER_MS) {
      return;
    }
    const copies = this.pool.get(name);
    if (!copies || copies.length === 0) {
      // Normally preloaded on Splash, but a Fast Refresh of this module swaps in a
      // fresh, empty instance mid-session — load on first use rather than stay mute.
      if (!this.ready) {
        void this.preload();
      }
      return;
    }

    this.reap(now);
    const sound = copies.find(s => !s.isPlaying()) ?? copies[0];
    this.lastPlayedAt.set(name, now);
    const epoch = this.epoch;
    sound.stop(() => {
      if (!this.foreground || epoch !== this.epoch) return;
      sound.setVolume(volume);
      sound.setSpeed(rate);
      sound.play();
    });
    this.playing.push({sound, startedAt: now});
  }

  /** Subtle variation across the full 4–64 cell campaign, not just short paths. */
  playArrowMove(pathLength: number): void {
    const length = Math.max(4, Math.min(64, pathLength));
    const semitones = 0.8 - (Math.log2(length / 4) / 4) * 1.6;
    this.play('arrow_move', Math.pow(2, semitones / 12), 0.65);
  }

  playBlocked(): void {
    this.play('arrow_blocked', 1, BLOCKED_VOLUME);
  }

  // Session checks the separate celebration preference. These can be heard with game sounds off.
  playCelebration(name: CelebrationSound): void {
    this.play(name, 1, name === 'level_complete' ? .8 : .55, true);
  }

  /** UI button click. */
  playClick(): void {
    this.play('ui_click', 1, CLICK_VOLUME);
  }

  playStar(index: 0 | 1 | 2): void {
    this.play((['star_1', 'star_2', 'star_3'] as const)[index]);
  }

  startMusic(): void {
    if (!this.foreground || !SaveStore.data.musicEnabled || !this.music || this.music.isPlaying()) {
      return;
    }
    this.music.setVolume(this.ducked ? MUSIC_DUCKED_VOLUME : MUSIC_VOLUME);
    this.music.play();
  }

  /**
   * MediaPlayer keeps going when the app is backgrounded, so the loop would carry on
   * over whatever the player switched to. Paused (not stopped) so it picks up where
   * it left off on return; `startMusic` still honours the Settings toggle.
   */
  private watchAppState(): void {
    this.appState?.remove();
    this.appState = AppState.addEventListener('change', status => {
      this.foreground = status === 'active';
      if (this.foreground) {
        this.startMusic();
      } else {
        this.epoch++;
        this.playing.forEach(voice => voice.sound.stop());
        this.playing.length = 0;
        if (this.music?.isPlaying()) this.music.pause();
      }
    });
  }

  stopMusic(): void {
    this.music?.stop();
  }

  /** §14 — ducked 6dB during the completion sequence. */
  duckMusic(ducked: boolean): void {
    this.ducked = ducked;
    this.music?.setVolume(ducked ? MUSIC_DUCKED_VOLUME : MUSIC_VOLUME);
  }

  /** Settings toggles take effect immediately, including on already-looping music. */
  applySettings(): void {
    if (SaveStore.data.musicEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  release(): void {
    this.epoch++;
    this.playing.length = 0;
    this.lastPlayedAt.clear();
    for (const copies of this.pool.values()) {
      for (const sound of copies) {
        sound.release();
      }
    }
    this.pool.clear();
    this.music?.release();
    this.music = null;
    this.appState?.remove();
    this.appState = null;
    this.ready = false;
    this.loading = null;
  }
}

export const Audio = new AudioServiceImpl();
