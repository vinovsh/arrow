/**
 * §15 — one namespaced key holding a versioned blob plus a migration function.
 * Corrupt data falls back to defaults without crashing and never discards a
 * recoverable bestScore.
 */

export const PREVIOUS_SAVE_KEY = 'arrow-escape/save/v1';
export const SAVE_KEY = 'arrow-escape/flight/v3';
export const CURRENT_SCHEMA_VERSION = 1;
export const CAMPAIGN_VERSION = 3;

export interface SaveData {
  schemaVersion: 1;
  campaignVersion: number;
  currentLevel: number;
  completedLevels: number[];
  levelStars: Record<number, 1 | 2 | 3>;
  levelScores: Record<number, number>;
  /** Fastest solve per level, in seconds (paused time excluded). */
  levelBestTimes: Record<number, number>;
  bestScore: number;
  soundEnabled: boolean;
  nightBoard: boolean;
  legacyAccess: number;
  musicEnabled: boolean;
  vibrationEnabled: boolean;
  tutorialCompleted: boolean;
  tutorialStepsSeen: number[];
}

export function defaultSave(): SaveData {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    campaignVersion: CAMPAIGN_VERSION,
    currentLevel: 1,
    completedLevels: [],
    levelStars: {},
    levelScores: {},
    levelBestTimes: {},
    bestScore: 0,
    nightBoard: false,
    legacyAccess: 1,
    soundEnabled: true,
    musicEnabled: true,
    vibrationEnabled: true,
    tutorialCompleted: false,
    tutorialStepsSeen: [],
  };
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function numberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v),
      )
    : [];
}

function numberRecord(
  value: unknown,
  min: number,
  max: number,
): Record<number, number> {
  const out: Record<number, number> = {};
  if (!isPlainObject(value)) {
    return out;
  }
  for (const [key, entry] of Object.entries(value)) {
    const id = Number(key);
    if (
      Number.isInteger(id) &&
      typeof entry === 'number' &&
      entry >= min &&
      entry <= max
    ) {
      out[id] = entry;
    }
  }
  return out;
}

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/**
 * Rebuilds a SaveData from whatever is on disk, field by field.
 *
 * Salvage is deliberately per-field rather than all-or-nothing: a save whose
 * levelStars map has been corrupted should still keep its bestScore and its unlocked
 * progress. Anything unreadable falls back to the default for that field alone.
 */
export function migrate(raw: unknown): SaveData {
  const base = defaultSave();
  if (!isPlainObject(raw)) {
    return base;
  }

  const stars = numberRecord(raw.levelStars, 1, 3) as Record<number, 1 | 2 | 3>;
  const scores = numberRecord(raw.levelScores, 0, Number.MAX_SAFE_INTEGER);

  // bestScore is the one number a player would genuinely mourn, so it is recovered
  // from the per-level totals when the stored field itself is unusable.
  const storedBest =
    typeof raw.bestScore === 'number' &&
    Number.isFinite(raw.bestScore) &&
    raw.bestScore >= 0
      ? raw.bestScore
      : 0;
  const derivedBest = Object.values(scores).reduce(
    (sum, value) => sum + value,
    0,
  );

  const result: SaveData = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    campaignVersion: CAMPAIGN_VERSION,
    currentLevel:
      typeof raw.currentLevel === 'number' && raw.currentLevel >= 1
        ? Math.floor(raw.currentLevel)
        : base.currentLevel,
    completedLevels: numberArray(raw.completedLevels),
    levelStars: stars,
    levelScores: scores,
    levelBestTimes: numberRecord(
      raw.levelBestTimes,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    bestScore: Math.max(storedBest, derivedBest),
    nightBoard: bool(raw.nightBoard, false),
    legacyAccess: typeof raw.legacyAccess === 'number' ?
      Math.min(500, Math.max(1, Math.floor(raw.legacyAccess))) : 1,
    soundEnabled: bool(raw.soundEnabled, base.soundEnabled),
    musicEnabled: bool(raw.musicEnabled, base.musicEnabled),
    vibrationEnabled: bool(raw.vibrationEnabled, base.vibrationEnabled),
    tutorialCompleted: bool(raw.tutorialCompleted, base.tutorialCompleted),
    tutorialStepsSeen: numberArray(raw.tutorialStepsSeen),
  };
  if (raw.campaignVersion === 2) {
    const unlocked = result.completedLevels.reduce(
      (high, id) => Math.max(high, id + 1), result.currentLevel,
    );
    // Keep the previous key intact. Only unlocks transfer to the redesigned boards.
    return {
      ...base,
      legacyAccess: Math.min(500, Math.floor(unlocked)),
      bestScore: result.bestScore,
      soundEnabled: result.soundEnabled,
      musicEnabled: result.musicEnabled,
      vibrationEnabled: result.vibrationEnabled,
    };
  }
  if (raw.campaignVersion !== CAMPAIGN_VERSION) {
    return {
      ...base,
      bestScore: result.bestScore,
      soundEnabled: result.soundEnabled,
      musicEnabled: result.musicEnabled,
      vibrationEnabled: result.vibrationEnabled,
    };
  }
  return result;
}
