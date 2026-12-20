import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {AppIcon} from '../components/AppIcon';
import {ClickPressable} from '../components/ClickPressable';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {RootStackParamList} from '../navigation/types';
import {theme} from '../theme/theme';
import {menuTheme} from '../theme/menuTheme';
import {MenuBackdrop} from '../components/MenuBackdrop';
import {LevelProgress} from '../components/LevelProgress';
import {type as typography} from '../theme/typography';
import {GameHeader, GAME_HEADER_HEIGHT} from '../components/GameHeader';
import {HintPill} from '../components/HintPill';
import {FitButton} from '../components/FitButton';
import {CoachMark} from '../components/CoachMark';
import {EmojiReaction} from '../components/EmojiReaction';
import {ReactionMilestones, reactionFor} from '../game/celebration/reactions';
import type {Reaction} from '../game/celebration/reactions';
import {TutorialTapGuide} from '../components/TutorialTapGuide';
import {DevOverlay} from '../components/DevOverlay';
import {HintModal} from '../components/HintModal';
import {PauseOverlay} from '../components/PauseOverlay';
import {OutOfLivesOverlay} from '../components/OutOfLivesOverlay';
import {LevelCompleteOverlay} from '../components/LevelCompleteOverlay';
import {Board} from '../game/renderer/Board';
import {EscapingArrow} from '../game/renderer/EscapingArrow';
import {ShakingArrow} from '../game/renderer/ShakingArrow';
import {BoardViewport} from '../game/renderer/BoardViewport';
import type {ViewportHandle} from '../game/renderer/BoardViewport';
import {ParticleSystem} from '../game/renderer/ParticleSystem';
import type {ParticleHandle} from '../game/renderer/ParticleSystem';
import type {ArrowVisualState} from '../game/renderer/ArrowRenderer';
import {buildArrowGeometry} from '../game/renderer/arrowGeometry';
import {GameEngine, MAX_HEARTS} from '../game/engine/GameEngine';
import {
  HINT_AUTOFOCUS_ARROWS,
  HINT_FOCUS_SCALE,
  HintService,
} from '../game/engine/HintService';
import {computeScore} from '../game/engine/ScoreManager';
import type {ScoreBreakdown} from '../game/engine/ScoreManager';
import {TutorialController} from '../game/tutorial/TutorialController';
import type {ActiveCoachMark} from '../game/tutorial/TutorialController';
import {getLevel, preloadAround, TOTAL_LEVELS} from '../game/levels';
import {computeBoardMetrics} from '../utils/layout';
import {renderTierFor} from '../app/featureFlags';
import {SaveStore} from '../storage/SaveStore';
import {Audio} from '../audio/AudioService';
import {Haptics} from '../haptics/HapticService';
import {Ads} from '../ads/AdService';
// TEMPORARY — tap-latency instrumentation, see src/utils/tapTrace.ts.
import {trace} from '../utils/tapTrace';

type Props = NativeStackScreenProps<RootStackParamList, 'Game'>;

/** Reserve space for controls and progress; the gesture viewport takes the rest. */
const HEADER_HEIGHT = GAME_HEADER_HEIGHT;
const FOOTER_HEIGHT = 110;
const COACH_HEIGHT = 48;
/** §9.3 — the blocker outline holds for 300ms. */
const BLOCKER_HIGHLIGHT_MS = 300;
/** §3.3 — the silent assist pulses one valid arrow for 1.2s at 60% strength. */
const ASSIST_PULSE_MS = 1200;
/** §3.3 — if still stuck 30s after the assist, the HINT pill pulses once. */
const ASSIST_ESCALATE_MS = 30000;
const IDLE_POLL_MS = 1000;

const freshVisual = (): ArrowVisualState => ({
  state: 'active',
  shaking: false,
  highlighted: false,
  pulsing: false,
});

export function GameScreen({route, navigation}: Props): React.JSX.Element {
  trace('GameScreen render body');
  const {levelId} = route.params;
  const {width, height} = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const level = useMemo(() => getLevel(levelId), [levelId]);

  // §12 — game state lives in a plain GameEngine held in a ref, never in React state.
  const engineRef = useRef<GameEngine | null>(null);
  const hintsRef = useRef(new HintService());
  const tutorialRef = useRef<TutorialController | null>(null);
  const viewportRef = useRef<ViewportHandle>(null);
  const particlesRef = useRef<ParticleHandle>(null);

  if (
    level &&
    (!engineRef.current || engineRef.current.level.id !== level.id)
  ) {
    engineRef.current = new GameEngine(level);
    hintsRef.current = new HintService();
    tutorialRef.current = new TutorialController(engineRef.current);
  }
  const engine = engineRef.current;

  const [visuals, setVisuals] = useState<ArrowVisualState[]>(() =>
    (level?.arrows ?? []).map(freshVisual),
  );
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [hintsRemaining, setHintsRemaining] = useState(
    hintsRef.current.remaining,
  );
  const [renderScale, setRenderScale] = useState(1);

  const [paused, setPaused] = useState(false);
  const [hintModal, setHintModal] = useState(false);
  const [outOfLives, setOutOfLives] = useState(false);
  const [rewardLoading, setRewardLoading] = useState(false);
  const [rewardError, setRewardError] = useState<string | null>(null);
  const rewardInFlight = useRef(false);
  const [complete, setComplete] = useState<ScoreBreakdown | null>(null);
  const [newHighScore, setNewHighScore] = useState(false);
  const [bestTime, setBestTime] = useState<{
    seconds: number | null;
    isNew: boolean;
  } | null>(null);
  const [extraHintUsed, setExtraHintUsed] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const finished = useRef(false);
  const attempt = useRef(0);
  const leaving = useRef(false);
  const generation = attempt.current;
  const night = SaveStore.data.nightBoard;
  const [coachMark, setCoachMark] = useState<ActiveCoachMark | null>(null);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const reactionMilestones = useRef(new ReactionMilestones());
  const [hintPillPulsing, setHintPillPulsing] = useState(false);
  const [offscreenBlocker, setOffscreenBlocker] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [liveScale, setLiveScale] = useState(1);

  /**
   * §9.4 — how many arrows are still flying off the board.
   *
   * The engine cannot answer this. `resolveTap` clears an arrow's cells the moment it
   * is tapped — that is deliberate, so whatever it was blocking is free immediately
   * rather than after the flight — which means `activeCount` reaches zero when the
   * last arrow is *resolved*, not when it has finished leaving. Tap two arrows in
   * quick succession and the short one lands first: the win used to fire on its
   * completion, throwing the Level Complete overlay up over the other arrow still
   * visibly in flight. Counted here instead, so the sequence waits for the board to
   * actually be empty.
   */
  const inFlight = useRef(0);

  // Ignore stale timers and UI-thread completions from the previous attempt.
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const clearTimers = useCallback(() => {
    timers.current.forEach(timer => clearTimeout(timer));
    timers.current.clear();
  }, []);
  const schedule = useCallback((fn: () => void, delay: number) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      fn();
    }, delay);
    timers.current.add(timer);
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  const assistUsed = useRef(false);
  const assistEscalated = useRef(false);
  const firstBlockSeen = useRef(false);

  const availableHeight =
    height -
    insets.top -
    insets.bottom -
    HEADER_HEIGHT -
    FOOTER_HEIGHT -
    COACH_HEIGHT;
  const metrics = useMemo(
    () => computeBoardMetrics(width, availableHeight, level?.gridSize ?? 8),
    [width, availableHeight, level?.gridSize],
  );
  const tier = useMemo(
    () => renderTierFor(level?.arrows.length ?? 0),
    [level?.arrows.length],
  );

  /**
   * §9.2 — how far past the board edge an escaping arrow has to travel before the
   * viewport stops drawing it, per direction.
   *
   * `BoardViewport` clips, and the board is centred inside it, so the gap between the
   * board edge and that clip is exactly the centring offset. On a width-fitted board
   * that is a few dp at the sides but around 90dp top and bottom — an arrow retired
   * at the board edge is retired in plain sight. Measured at scale 1 on purpose:
   * zooming in pushes the board edge off-screen, which only makes an arrow leave
   * sooner, so the unzoomed board is the case that has to be right.
   */
  const clearance = useMemo(
    () => ({
      L: metrics.originX,
      R: metrics.originX,
      U: metrics.originY,
      D: metrics.originY,
    }),
    [metrics.originX, metrics.originY],
  );

  const patchVisual = useCallback(
    (index: number, patch: Partial<ArrowVisualState>) => {
      setVisuals(previous => {
        const next = [...previous];
        next[index] = {...next[index], ...patch};
        return next;
      });
    },
    [],
  );

  // ------------------------------------------------------------------ lifecycle

  useEffect(() => {
    if (!level || !engine) {
      return;
    }
    preloadAround(level.id);
    finished.current = false;
    setVisuals(level.arrows.map(freshVisual));
    inFlight.current = 0;
    reactionMilestones.current.reset();
    setReaction(null);
    setHearts(engine.hearts);

    setHintsRemaining(hintsRef.current.remaining);
    assistUsed.current = false;
    assistEscalated.current = false;
    firstBlockSeen.current = false;
    // §5.5 — zoom resets to fit on every level change and is not persisted.
    viewportRef.current?.reset();
    setCoachMark(tutorialRef.current?.onLevelStart() ?? null);
  }, [level, engine]);

  // §3.3 — struggle detection. Polled rather than driven by taps, because two of its
  // three triggers are about time passing with nothing happening.
  useEffect(() => {
    if (!engine || complete || paused || hintModal || outOfLives) {
      return;
    }
    const timer = setInterval(() => {
      if (assistUsed.current) {
        if (
          !assistEscalated.current &&
          engine.secondsSinceLastMove * 1000 > ASSIST_ESCALATE_MS
        ) {
          assistEscalated.current = true;
          setHintPillPulsing(true);
          schedule(() => setHintPillPulsing(false), 1400);
        }
        return;
      }
      const threshold = tutorialRef.current?.assistAfterSeconds() ?? 25;
      const stuck =
        engine.consecutiveBlockedTaps >= 2 ||
        engine.secondsSinceLastMove >= threshold ||
        engine.elapsedSeconds > 2.5 * engine.level.parTime;
      if (!stuck) {
        return;
      }
      const suggestion = hintsRef.current.suggest(engine.detector);
      if (suggestion < 0) {
        return;
      }
      // No modal, no text, no sound, no score penalty (§3.3).
      assistUsed.current = true;
      patchVisual(suggestion, {pulsing: true});
      schedule(
        () => patchVisual(suggestion, {pulsing: false}),
        ASSIST_PULSE_MS,
      );
    }, IDLE_POLL_MS);
    return () => clearInterval(timer);
  }, [engine, complete, paused, hintModal, outOfLives, patchVisual, schedule]);

  // ------------------------------------------------------------------ tap

  const finishLevel = useCallback(() => {
    if (!engine || finished.current) {
      return;
    }
    finished.current = true;
    engine.pause();
    const breakdown = computeScore({
      challengeBonus: engine.challenge.bonus,
      n: engine.level.arrows.length,
      blockedTaps: engine.blockedTaps,
      hintsUsed: engine.hintsUsed,
      elapsedSeconds: engine.elapsedSeconds,
      parTime: engine.level.parTime,
    });
    const isHigh = SaveStore.isNewHighScore(engine.level.id, breakdown.total);
    const previousTime = SaveStore.bestTimeFor(engine.level.id);
    SaveStore.recordCompletion(
      engine.level.id,
      breakdown.stars,
      breakdown.total,
      breakdown.elapsedSeconds,
    );
    // §15 — always flushed on level complete, never left to the debounce.
    void SaveStore.flush();

    setNewHighScore(isHigh);
    setBestTime({
      seconds: previousTime,
      // A first solve is a best time by definition, but "New!" there is noise.
      isNew: previousTime !== null && breakdown.elapsedSeconds < previousTime,
    });
    setComplete(breakdown);
    setReaction(
      reactionFor(
        engine.level,
        'complete',
        engine.blockedTaps,
        engine.hintsUsed,
      ),
    );
    setCoachMark(tutorialRef.current?.onWin() ?? null);

    // §9.4 — the viewport springs back to fit as the final arrow exits.
    viewportRef.current?.reset();
    particlesRef.current?.burst(metrics.size / 2, metrics.size / 2, 60);
  }, [engine, metrics.size]);

  // An emptied board counts as a win only once every arrow has finished leaving it:
  // nothing left for the player to tap (`activeCount`) *and* nothing left on screen
  // (`inFlight`). Both conditions are needed — see the note on `inFlight`.
  const onEscapeComplete = useCallback(
    (index: number) => {
      if (generation !== attempt.current || !engine || engine.stateOf(index) !== 'escaped') {
        return;
      }
      patchVisual(index, {state: 'escaped'});
      inFlight.current = Math.max(0, inFlight.current - 1);
      if (engine && engine.activeCount === 0 && inFlight.current === 0) {
        finishLevel();
      }
    },
    [engine, patchVisual, finishLevel, generation],
  );

  const onShakeComplete = useCallback(
    (index: number) => {
      if (generation === attempt.current) {
        patchVisual(index, {shaking: false});
      }
    },
    [patchVisual, generation],
  );

  const handleTap = useCallback(
    (boardX: number, boardY: number, scale: number, releasedAt: number) => {
      // Stamp the flight on the UI thread at release, before crossing into JS.
      const tappedAt = releasedAt;
      trace('handleTap entered');
      if (!engine || complete || paused || outOfLives || hintModal || finished.current || generation !== attempt.current) {
        return;
      }
      if (coachMark && engine.level.id !== 1) {
        // §6 — a coach mark is dismissible by tapping anywhere, and the overlay never
        // blocks the target, so the same tap also plays.
        tutorialRef.current?.dismiss();
        setCoachMark(null);
      }

      const index = engine.hitTest(
        boardX / metrics.cellSize,
        boardY / metrics.cellSize,
        metrics.cellSize,
        scale,
      );
      trace('hitTest done');
      const outcome = engine.resolveTap(index);
      trace('resolveTap done');

      if (outcome.kind === 'escaped') {
        if (
          reactionMilestones.current.reachedHalfway(
            engine.level.arrows.length - engine.activeCount,
            engine.level.arrows.length,
          )
        ) {
          setReaction(reactionFor(engine.level, 'halfway'));
        }
        if (engine.level.id === 1) {
          setCoachMark(tutorialRef.current?.onArrowRemoved() ?? null);
        }
        const arrow = engine.level.arrows[outcome.arrowIndex];
        // 'escaping' hands the arrow to MovingArrow, which flies it off the board and
        // only then reports back. The engine has already cleared its cells, so the
        // arrow cannot be tapped again and whatever it was blocking is free to tap
        // immediately rather than waiting out the flight.
        inFlight.current += 1;
        if (outcome.boardCleared) {
          engine.pause();
        }
        patchVisual(outcome.arrowIndex, {
          state: 'escaping',
          shaking: false,
          pulsing: false,
          escapeStartedAt: tappedAt,
        });
        trace('setState escaping dispatched');
        // One soft whoosh accompanies the arrow; no separate click on game taps.
        Audio.playArrowMove(arrow.cells.length);
        Haptics.light();
        // No particle trail behind the escaping arrow. The arrow's own motion is the
        // feedback; the field of sparks behind it was decoration on top of that, and
        // filling it cost tens of milliseconds of marshalling between the JS and UI
        // runtimes on the frame right after the tap. The completion burst (§9.4) is
        // untouched — that one is the reward, not a per-tap flourish.
        trace('handleTap done, React now owns the time');
        return;
      }

      if (outcome.kind === 'blocked') {
        Audio.playBlocked();
        Haptics.selection();
        // §9.3 — the shake is a transform, so it runs in the moving layer too.
        patchVisual(outcome.arrowIndex, {shaking: true});
        // §2.2 — flash the *blocker*. On a dense board "why didn't that move?" is
        // otherwise unanswerable, and this is the single highest-value cue here.
        patchVisual(outcome.blockerIndex, {highlighted: true});
        schedule(
          () => patchVisual(outcome.blockerIndex, {highlighted: false}),
          BLOCKER_HIGHLIGHT_MS,
        );

        // §9.3 — if the blocker is off-screen while zoomed, point at it.
        if (scale > 1.05) {
          const blocker = buildArrowGeometry(
            engine.level.arrows[outcome.blockerIndex],
            metrics.cellSize,
          );
          setOffscreenBlocker({
            x: blocker.headCentre.x,
            y: blocker.headCentre.y,
          });
          schedule(
            () => setOffscreenBlocker(null),
            BLOCKER_HIGHLIGHT_MS + 200,
          );
        }

        if (!firstBlockSeen.current) {
          firstBlockSeen.current = true;
          const mark = tutorialRef.current?.onFirstBlocked(
            outcome.blockerIndex,
          );
          if (mark) {
            setCoachMark(mark);
          }
        }

        if (outcome.heartLost) {
          Audio.play('life_lost');
          Haptics.medium();
          setHearts(engine.hearts);

          if (engine.hearts === 0) {
            Audio.play('game_over');
            engine.pause();
            setRewardError(null);
            setOutOfLives(true);
          }
        }
      }
    },
    [
      engine,
      complete,
      paused,
      outOfLives,
      generation,
      hintModal,
      schedule,
      coachMark,
      metrics.cellSize,
      patchVisual,
    ],
  );

  // ------------------------------------------------------------------ hint

  const openHint = useCallback(() => {
    if (!engine || !engine.activeCount || rewardInFlight.current) {
      return;
    }
    engine.pause();
    setRewardError(null);
    setCooldown(Math.ceil(hintsRef.current.cooldownRemainingMs() / 1000));
    setHintModal(true);
  }, [engine]);

  useEffect(() => {
    if (!hintModal || !cooldown) {
      return;
    }
    const timer = setInterval(() => {
      setCooldown(Math.ceil(hintsRef.current.cooldownRemainingMs() / 1000));
    }, 250);
    return () => clearInterval(timer);
  }, [hintModal, cooldown, rewardLoading]);

  const closeHint = useCallback(() => {
    if (rewardInFlight.current) {
      return;
    }
    setRewardError(null);
    setHintModal(false);
    engine?.resume();
  }, [engine]);

  const revealHint = useCallback((rewarded = false) => {
    if (!engine || !engine.activeCount) {
      return;
    }
    const goal = engine.challenge.gold;
    const target = goal && engine.challenge.goldActive
      ? goal.prerequisites.find(i => engine.detector.isFree(i)) ?? goal.index
      : -1;
    const index = target >= 0 && engine.detector.isFree(target)
      ? target
      : hintsRef.current.suggest(engine.detector);
    if (index < 0 || (!rewarded && !hintsRef.current.consume())) {
      return;
    }
    engine.resume();
    setHintModal(false);
    setRewardError(null);
    // §3.4 — using a hint forfeits three stars and the Perfect bonus. Nothing else.
    engine.hintsUsed++;
    setHintsRemaining(hintsRef.current.remaining);
    Audio.play('hint');
    Haptics.selection();

    const reveal = (): void => {
      patchVisual(index, {pulsing: true});
      schedule(() => patchVisual(index, {pulsing: false}), ASSIST_PULSE_MS);
    };

    // §3.4 — on boards of 40+ arrows the hint first brings its target on-screen.
    // Without this, a hint on a zoomed-in 14x14 board can point off-screen.
    if (engine.level.arrows.length >= HINT_AUTOFOCUS_ARROWS || (viewportRef.current?.currentScale() ?? 1) > 1.05) {
      const geometry = buildArrowGeometry(
        engine.level.arrows[index],
        metrics.cellSize,
      );
      viewportRef.current?.focusOn(
        geometry.headCentre.x,
        geometry.headCentre.y,
        HINT_FOCUS_SCALE,
      );
      schedule(reveal, 320);
    } else {
      reveal();
    }
  }, [engine, metrics.cellSize, patchVisual, schedule]);

  const watchForHint = useCallback(async () => {
    if (!engine || !engine.livesEnabled || hintsRef.current.remaining ||
        rewardInFlight.current || extraHintUsed || !Ads.enabled) {
      return;
    }
    rewardInFlight.current = true;
    setRewardLoading(true);
    setRewardError(null);
    try {
      const earned = await Ads.showRewarded('extra-hint');
      if (engineRef.current !== engine || generation !== attempt.current) {
        return;
      }
      if (earned) {
        setExtraHintUsed(true);
        revealHint(true);
      } else {
        setRewardError('The video ended early. You can keep playing for free.');
      }
    } catch {
      setRewardError('No video available. You can keep playing for free.');
    } finally {
      rewardInFlight.current = false;
      setRewardLoading(false);
    }
  }, [engine, extraHintUsed, generation, revealHint]);

  // ------------------------------------------------------------------ controls

  const restart = useCallback(() => {
    if (!engine || !level) {
      return;
    }
    if (rewardInFlight.current) {
      return;
    }
    clearTimers();
    attempt.current++;
    finished.current = false;
    engine.restart();
    setExtraHintUsed(false);
    setHintModal(false);
    setOffscreenBlocker(null);
    setHintPillPulsing(false);
    setCoachMark(tutorialRef.current?.onLevelStart() ?? null);
    firstBlockSeen.current = false;
    reactionMilestones.current.reset();
    setReaction(null);
    hintsRef.current.reset();
    setVisuals(level.arrows.map(freshVisual));
    inFlight.current = 0;
    setHearts(engine.hearts);
    setHintsRemaining(hintsRef.current.remaining);

    setPaused(false);
    setOutOfLives(false);
    setRewardError(null);
    setComplete(null);
    assistUsed.current = false;
    assistEscalated.current = false;
    viewportRef.current?.reset();
  }, [engine, level, clearTimers]);

  const goToNextLevel = useCallback(() => {
    if (!level || leaving.current) {
      return;
    }
    leaving.current = true;
    const next = level.id + 1;
    if (next > TOTAL_LEVELS) {
      navigation.navigate('Home');
      return;
    }
    navigation.replace('Game', {levelId: next});
  }, [level, navigation]);

  if (!level || !engine) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>
          Level {levelId} is not available.
        </Text>
        <ClickPressable onPress={() => navigation.navigate('Home')}>
          <Text style={styles.missingLink}>BACK TO HOME</Text>
        </ClickPressable>
      </View>
    );
  }

  const modalOpen = paused || hintModal || outOfLives || complete !== null || engine.activeCount === 0;
  const allowHintAd = engine.livesEnabled && !extraHintUsed && Ads.enabled && hintsRemaining === 0;
  const challenge = engine.challenge;
  const tip = challenge.message || (level.id < 5 ? 'Tap any part of an arrow' :
    challenge.released.length ? 'Tap a green dot to link exits' :
    level.id % 25 === 0 ? 'Chapter finale' : 'Link newly opened exits for bonus points');


  return (
    <View
      style={[
        styles.root,
        {paddingTop: insets.top, paddingBottom: insets.bottom},
      ]}>
      {/* Match Android system chrome to the pastel gameplay surface. */}
      <StatusBar
        barStyle="dark-content"
        backgroundColor={menuTheme.bg.base}
        translucent={false}
      />

      <MenuBackdrop />
      <GameHeader
        key={level.id}
        levelId={level.id}
        band={level.band}
        hearts={hearts}
        remaining={engine.activeCount}
        onBack={() => navigation.navigate('Home')}
        onPause={() => {
          if (modalOpen) {return;}
          engine.pause();
          setPaused(true);
        }}
        onDeveloper={__DEV__ ? () => setDevOpen(true) : undefined}
      />

      <View style={styles.coachSlot}>
        {(!coachMark || level.id === 1) && (
          <LevelProgress
            cleared={level.arrows.length - engine.activeCount}
            total={level.arrows.length}
          />
        )}
        {coachMark && level.id !== 1 && (
          <CoachMark
            mark={coachMark}
            onDismiss={() => {
              tutorialRef.current?.dismiss();
              setCoachMark(null);
            }}
          />
        )}
      </View>
      <View style={styles.boardArea}>
        <View pointerEvents="none" style={[styles.boardCard, night && styles.midnight]} />
        <BoardViewport
          ref={viewportRef}
          boardSize={metrics.size}
          viewportWidth={width}
          viewportHeight={availableHeight}
          onTap={handleTap}
          locked={modalOpen}
          onScaleSettled={scale => {
            setRenderScale(scale);
            setLiveScale(scale);
          }}>
          <View style={[styles.boardStack, night && styles.midnight]}>
            <Board
              level={level}
              guidedArrow={
                coachMark?.step.gesture === 'tap' ? coachMark.arrowIndex : -1
              }
              cellSize={metrics.cellSize}
              arrowStates={visuals}
              goldIndex={challenge.goldActive ? challenge.gold?.index : undefined}
              links={level.id > 1 ? challenge.released : []}
              night={night}
              renderScale={renderScale}
            />
            {level.id === 1 && coachMark && coachMark.arrowIndex >= 0 && (
              <TutorialTapGuide
                arrow={level.arrows[coachMark.arrowIndex]}
                cellSize={metrics.cellSize}
                boardSize={metrics.size}
              />
            )}

            {/* Arrows in motion, each in its own layer above the board. An escaping
                arrow deforms like a rope being pulled out; a blocked one keeps its
                shape and bumps. Either way nothing still on the board shifts. */}
            {visuals.map((visual, index) => {
              if (visual.state === 'escaping') {
                return (
                  <EscapingArrow
                    key={`${generation}-${level.arrows[index].id}-escape`}
                    arrow={level.arrows[index]}
                    index={index}
                    gridSize={level.gridSize}
                    cellSize={metrics.cellSize}
                    tier={tier}
                    clearance={clearance[level.arrows[index].direction]}
                    startedAt={visual.escapeStartedAt}
                    onComplete={onEscapeComplete}
                  />
                );
              }
              if (visual.shaking) {
                return (
                  <ShakingArrow
                    key={`${generation}-${level.arrows[index].id}-shake`}
                    arrow={level.arrows[index]}
                    index={index}
                    gridSize={level.gridSize}
                    cellSize={metrics.cellSize}
                    tier={tier}
                    onComplete={onShakeComplete}
                  />
                );
              }
              return null;
            })}

            <ParticleSystem ref={particlesRef} size={metrics.size} />
          </View>
        </BoardViewport>

        {reaction && (
          <EmojiReaction
            key={`${level.id}-${reaction.kind}`}
            reaction={reaction}
            onFinish={() => setReaction(null)}
          />
        )}

        {offscreenBlocker && (
          <View style={styles.chevron} pointerEvents="none">
            <Text style={styles.chevronGlyph}>›</Text>
          </View>
        )}
      </View>

      <View style={styles.footer}>
        <View style={styles.footerActions}>
          <ClickPressable
            style={styles.restart} accessibilityRole="button"
            accessibilityLabel="Restart level" disabled={modalOpen}
            onPress={restart}>
            <AppIcon name="restart" color={menuTheme.brand.tagline} size={23} />
            <Text style={styles.restartLabel}>Restart</Text>
          </ClickPressable>
          <HintPill
            rewardAvailable={allowHintAd}
            remaining={hintsRemaining}
            pulsing={hintPillPulsing}
            disabled={modalOpen}
            onPress={openHint}
          />
          <FitButton
            visible
            disabled={modalOpen}
            onPress={() => viewportRef.current?.reset()}
          />
        </View>
        <Text style={[styles.footerTip, challenge.goldActive && styles.goldText]}
          numberOfLines={1} adjustsFontSizeToFit>
          {tip}
        </Text>
      </View>

      <HintModal
        visible={hintModal}
        remaining={hintsRemaining}
        rewarded={allowHintAd}
        loading={rewardLoading}
        cooldown={cooldown}
        error={rewardError}
        onConfirm={() => {
          if (allowHintAd) {
            void watchForHint();
          } else {
            revealHint();
          }
        }}
        onCancel={closeHint}
      />

      <PauseOverlay
        visible={paused}
        hintsRemaining={hintsRemaining}
        onResume={() => {
          engine.resume();
          setPaused(false);
        }}
        onRestart={restart}
        onQuit={() => {
          setPaused(false);
          navigation.navigate('Home');
        }}
        onHint={() => {
          setPaused(false);
          openHint();
        }}
      />

      <OutOfLivesOverlay
        visible={outOfLives}
        loading={rewardLoading}
        error={rewardError}
        onWatchVideo={() => {
          if (rewardInFlight.current) {
            return;
          }
          rewardInFlight.current = true;
          setRewardLoading(true);
          setRewardError(null);
          void Ads.showRewarded('extra-life')
            .then(granted => {
              if (engineRef.current !== engine) {
                return;
              }
              if (granted) {
                engine.grantExtraLife();
                setHearts(engine.hearts);
                engine.resume();
                setOutOfLives(false);
              } else {
                setRewardError(
                  'Finish the rewarded ad to get a heart, or restart the level.',
                );
              }
            })
            .catch((error: unknown) => {
              if (engineRef.current === engine) {
                setRewardError(
                  error instanceof Error
                    ? error.message
                    : 'The ad is unavailable. Please try again.',
                );
              }
            })
            .finally(() => {
              rewardInFlight.current = false;
              setRewardLoading(false);
            });
        }}
        onRetry={restart}
      />

      {complete && reaction?.kind !== 'complete' && (
        <LevelCompleteOverlay
          visible={complete !== null}
          breakdown={complete}
          newHighScore={newHighScore}
          levelId={level.id}
          newBestTime={bestTime?.isNew ?? false}
          levelsCompleted={SaveStore.data.completedLevels.length}
          onNext={goToNextLevel}
          onHome={() => navigation.navigate('Home')}
        />
      )}

      {__DEV__ && devOpen && (
        <DevOverlay
          engine={engine}
          scale={liveScale}
          onJump={id => {
            setDevOpen(false);
            navigation.replace('Game', {levelId: id});
          }}
          onRestart={() => {
            setDevOpen(false);
            restart();
          }}
          onRevealSolution={order => {
            setDevOpen(false);
            // Pulse the canonical solve order in sequence, 220ms apart.
            order.forEach((index, step) => {
              if (index < 0) {
                return;
              }
              schedule(() => {
                patchVisual(index, {pulsing: true});
                schedule(() => patchVisual(index, {pulsing: false}), 400);
              }, step * 220);
            });
          }}
          onClose={() => setDevOpen(false)}
        />
      )}

    </View>
  );
}

/** Pastel controls surround an opaque white play surface; gestures keep their viewport coordinates. */
const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: menuTheme.bg.base},
  coachSlot: {
    height: COACH_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  midnight: {backgroundColor: '#0B112A', borderColor: '#233B64'},
  boardArea: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  boardCard: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 12,
    right: 12,
    borderRadius: 28,
    backgroundColor: theme.board.bg,
    borderWidth: 1,
    borderColor: menuTheme.bg.border,
  },
  // Sized by the board, but never clipping it: the exit animation lives here.
  boardStack: {
    overflow: 'visible',
    backgroundColor: theme.board.bg,
    borderRadius: 24,
  },
  footer: {
    height: FOOTER_HEIGHT,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  restart: {
    minWidth: 70, height: 56, borderRadius: 20, paddingHorizontal: 8,
    backgroundColor: menuTheme.bg.panel, borderColor: menuTheme.bg.border,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  restartLabel: {...typography.ui(11), color: menuTheme.text.primary},
  goldText: {color: '#945100'},
  footerTip: {...typography.ui(13), color: menuTheme.text.secondary, paddingHorizontal: 10},
  chevron: {
    position: 'absolute',
    right: 4,
    top: '50%',
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: theme.board.chip,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.95,
  },
  chevronGlyph: {fontSize: 18, color: theme.board.chipText},
  missing: {
    flex: 1,
    backgroundColor: theme.board.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space.md,
  },
  missingText: {...typography.body(15), color: theme.board.chipText},
  missingLink: {
    ...typography.ui(13),
    color: theme.brand.tagline,
    letterSpacing: 2,
  },
});
