/** The session sends committed game state only. The renderer never awards progress. */
import type {Attempt} from './engine';
import type {CelebrationSound} from '../audio/AudioService';

export type Mood = 'happy' | 'excited' | 'surprised' | 'confused' | 'thinking' | 'celebrating' | 'encouraging';
export type CueKind = 'praise' | 'blocked' | 'support' | 'combo' | 'achievement' | 'milestone' | 'complete';
export interface Cue {
  key: number;
  kind: CueKind;
  mood: Mood;
  text: string;
  intensity: number;
  arrow: number;
  sound?: CelebrationSound;
  percent?: number;
  until: number;
}

export interface RunStats {
  combo: number;
  longest: number;
  elapsed: number;
  timed: boolean;
}
export interface Result {
  moves: number;
  elapsed: number;
  timed: boolean;
  stars: 1 | 2 | 3;
  best: boolean;
  badges: string[];
  title: string;
  longest: number;
}

const compliments = ['Nice!', 'Good Move!', 'Awesome!', 'Brilliant!', 'Great Job!', 'Perfect Move!', 'Excellent!'];
const mistakes = ['Oops!', 'Not This One!', 'Blocked!', 'Try Another Arrow!', 'Almost!', "Let's Find Another Way!"];
const support = ["Don't Give Up!", 'You Can Do This!', 'Take Your Time!', 'Think Before You Tap!', 'One Step at a Time!'];
const victories = ['WOW! Amazing!', 'Fantastic!', "You’re a Master!", 'Outstanding Performance!', 'Another Level Conquered!'];
const stages = [
  [10, 'Great Start!', 1], [25, "You're Doing Great!", 2], [50, 'Halfway There!', 3],
  [75, 'Almost There!', 4], [90, 'Just a Little More!', 5], [100, 'Level Completed!', 6],
] as const;
const combos: Record<number, [string, CelebrationSound, number]> = {
  3: ['Nice Combo!', 'combo_three', 1], 5: ['Amazing Combo!', 'combo_five', 2],
  8: ['Incredible!', 'combo_eight', 3], 10: ['UNSTOPPABLE!', 'combo_ten', 4],
  15: ['LEGENDARY!', 'combo_fifteen', 5],
};
const priority: Record<CueKind, number> = {
  praise: 1, blocked: 2, support: 2, combo: 3, achievement: 4, milestone: 5, complete: 6,
};
const wrongCount = (run: Attempt) => 3 + run.revives - run.hearts;

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export class GameReactionManager {
  cue: Cue | null = null;
  result: Result | null = null;
  combo = 0;
  private total = 0;
  private level = 1;
  private cleared = 0;
  private wrong = 0;
  private longest = 0;
  private stage = 0;
  private elapsed = 0;
  private since: number | null = null;
  private timed = true;
  private key = 0;
  private nextPraise = 0;
  private nextWarning = 0;
  private consecutiveErrors = 0;
  private successes = 0;
  private warnings = 0;
  private encouragements = 0;
  private wins = 0;

  reset(level: number, total: number, run: Attempt, stats?: RunStats) {
    this.level = level;
    this.total = total;
    this.cleared = run.gone.length;
    this.wrong = wrongCount(run);
    this.result = this.cue = null;
    this.nextPraise = this.nextWarning = this.stage = this.consecutiveErrors = 0;
    // Restore the watermark without replaying crossed thresholds.
    while (this.stage < stages.length && 100 * this.cleared >= total * stages[this.stage][0]) {
      this.stage++;
    }
    const valid = stats && Number.isSafeInteger(stats.combo) && Number.isSafeInteger(stats.longest) &&
      stats.combo >= 0 && stats.combo <= stats.longest && stats.longest <= this.cleared &&
      Number.isFinite(stats.elapsed) && stats.elapsed >= 0;
    this.combo = valid && stats ? stats.combo : 0;
    this.longest = valid && stats ? stats.longest : 0;
    this.elapsed = valid && stats ? stats.elapsed : 0;
    this.timed = valid && stats ? stats.timed === true : !this.cleared && !this.wrong && !run.hintsUsed;
    this.since = null;
  }

  resume(now = Date.now()) {
    if (this.since === null && !this.result) this.since = now;
  }
  pause(now = Date.now()) {
    this.elapsed = this.time(now);
    this.since = null;
    this.cue = null;
  }
  private time(now: number) {
    return this.elapsed + (this.since === null ? 0 : Math.max(0, now - this.since));
  }
  save(now = Date.now()): RunStats {
    return {combo: this.combo, longest: this.longest, timed: this.timed, elapsed: this.time(now)};
  }

  private show(kind: CueKind, mood: Mood, text: string, intensity: number, arrow: number,
    now: number, sound?: CelebrationSound, percent?: number): Cue | null {
    const old = this.cue;
    // A single channel. A new milestone can replace an earlier one, never stack with it.
    if (old && old.until > now && priority[old.kind] > priority[kind]) return null;
    const until = now + (kind === 'milestone' || kind === 'achievement' ? 1450 : 1150);
    this.nextPraise = until + 1850;
    this.cue = {key: ++this.key, kind, mood, text, intensity, arrow, sound, percent, until};
    return this.cue;
  }

  /** Null means no new presentation or sound. Blocked moves still reset the streak. */
  committed(run: Attempt, arrow: number, now = Date.now()): Cue | null {
    if (this.result || this.cleared >= this.total) return null;
    const wrong = wrongCount(run);
    if (wrong === this.wrong + 1 && run.gone.length === this.cleared) {
      this.wrong = wrong;
      this.combo = 0;
      this.consecutiveErrors++;
      if (this.cue?.kind === 'praise' || this.cue?.kind === 'combo') this.cue = null;
      if (!run.hearts || now < this.nextWarning) return null;
      this.nextWarning = now + 900;
      if (this.consecutiveErrors > 1 || wrong > 1) {
        return this.show('support', 'encouraging', support[(this.level - 1 + this.encouragements++) % support.length],
          0, arrow, now);
      }
      const index = (this.level - 1 + this.warnings++) % mistakes.length;
      return this.show('blocked', index % 2 ? 'confused' : 'surprised', mistakes[index], 0, arrow, now);
    }
    if (wrong !== this.wrong || run.gone.length !== this.cleared + 1 || run.gone[this.cleared] !== arrow) return null;
    this.cleared++;
    this.consecutiveErrors = 0;
    this.longest = Math.max(this.longest, ++this.combo);
    // A single tutorial tap can cross multiple thresholds. Show the highest
    // threshold reached, so the final tap always produces the completion cue.
    const before = this.stage;
    while (this.stage < stages.length && this.cleared * 100 >= this.total * stages[this.stage][0]) {
      this.stage++;
    }
    if (this.stage > before) {
      const [percent, message, power] = stages[this.stage - 1];
      if (percent === 100) {
        this.pause(now);
        return this.show('complete', 'celebrating', message, power, arrow, now, 'level_complete', percent);
      }
      return this.show('milestone', percent >= 50 ? 'celebrating' : 'excited', message, power,
        arrow, now, percent === 50 ? 'halfway' : 'glint', percent);
    }
    const combo = combos[this.combo];
    if (combo) {
      const [caption, sound, intensity] = combo;
      return this.show(this.combo === 15 ? 'achievement' : 'combo', 'excited', caption, intensity, arrow, now, sound);
    }
    // Give space to the puzzle. Only the first and spaced-out moves are eligible.
    if (now < this.nextPraise || (this.cleared !== 1 && (this.cleared + this.level) % 7)) return null;
    const text = compliments[(this.level - 1 + this.successes++) % compliments.length];
    return this.show('praise', 'happy', text, 1, arrow, now, text === 'Perfect Move!' ? 'glint' : undefined);
  }

  finish(previous: number, points: number, unique: number): Result | null {
    if (this.result || this.cleared !== this.total || !this.total) return null;
    const badges: string[] = [];
    if (previous === 0) {
      if ([10, 50, 100].includes(unique)) badges.push(unique + ' levels cleared');
      if ([500, 1000, 2000, 3000, 4000].includes(this.level)) badges.push('Level ' + this.level + ' conquered');
    }
    if (!this.wrong) badges.push('Flawless');
    if (this.timed && this.elapsed > 0 && this.elapsed <= this.total * 1500) badges.push('Quick clear');
    if (this.longest >= 15) badges.push('Legendary streak');
    this.result = {
      elapsed: this.elapsed, timed: this.timed, moves: this.total + this.wrong,
      stars: !this.wrong ? 3 : this.wrong === 1 ? 2 : 1,
      best: previous > 0 && points > previous, badges, longest: this.longest,
      title: victories[(this.level - 1 + this.wins++) % victories.length],
    };
    return this.result;
  }
}
