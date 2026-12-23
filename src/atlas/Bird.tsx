import React, {useEffect, useRef, useState} from 'react';
import {DeviceEventEmitter, Pressable, requireNativeComponent, StyleSheet} from 'react-native';
import type {ViewProps} from 'react-native';
import {Audio} from '../audio/AudioService';
import {Haptics} from '../haptics/HapticService';
import {Sprite} from './Sky';
import {Companion} from './ReactionView';
import type {Mood} from './GameReactionManager';

const Surface = requireNativeComponent<ViewProps & {scene: string}>('BirdSurface');
// Indices are shared with bird.vert and BirdRenderer.durations.
const actions = ['idle', 'hop', 'spin', 'curious', 'flap', 'shock', 'dance', 'win', 'think', 'worry'] as const;
export type BirdAction = typeof actions[number];
const fallbackMood: Record<BirdAction, Mood> = {
  idle: 'happy', hop: 'happy', spin: 'excited', curious: 'confused', flap: 'excited',
  shock: 'surprised', dance: 'excited', win: 'celebrating', think: 'thinking', worry: 'encouraging',
};

interface Props {
  width: number;
  home?: boolean;
  active: boolean;
  interactive?: boolean;
  motion: boolean;
  low?: boolean;
  signal?: number;
  action?: BirdAction;
}

export const Bird = React.memo(function Bird({
  width, home = false, active, interactive = true, motion, low = false, signal = 0, action = 'idle',
}: Props) {
  const height = width * (home ? 617 / 810 : 439 / 496);
  const [fallback, setFallback] = useState(false);
  const [gesture, setGesture] = useState<{id: number; signal: number; kind: BirdAction}>();
  const [illustration, setIllustration] = useState<BirdAction>('idle');
  const lastTap = useRef(0);
  const initial = useRef(signal);
  const tap = gesture?.signal === signal ? gesture : undefined;
  const kind = tap?.kind ?? (initial.current === signal ? 'idle' : action);
  const token = signal + '/' + (tap?.id ?? 0);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('BirdSurfaceUnavailable', () => setFallback(true));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!active) lastTap.current = 0;
    if (!fallback) return;
    setIllustration(active ? kind : 'idle');
    const timer = setTimeout(() => setIllustration('idle'), 830);
    return () => clearTimeout(timer);
  }, [active, fallback, kind, token]);

  function react(hold: boolean) {
    if (!active || !interactive) return;
    const now = Date.now();
    const twice = !hold && lastTap.current > 0 && now - lastTap.current < 350;
    lastTap.current = twice || hold ? 0 : now;
    setGesture(prev => ({id: (prev?.id ?? 0) + 1, signal, kind: hold ? 'curious' : twice ? 'spin' : 'hop'}));
    Audio.play('chirp', hold ? .83 : twice ? 1.17 : 1, .57);
    Haptics.light();
  }

  const scene = JSON.stringify({home, active, low, motion, token, action: actions.indexOf(kind)});
  return (
    <Pressable style={[styles.bird, {width, height}]} disabled={!active || !interactive} accessibilityRole="button"
      accessibilityLabel={home ? 'Home bird' : 'Level bird'}
      accessibilityHint="Tap for a happy chirp, tap twice for a spin or hold for a curious look."
      onPress={() => react(false)} delayLongPress={465} onLongPress={() => react(true)}>
      {fallback ? (home && illustration === 'idle' ? <Sprite kind="flying" width={width}/> :
        <Companion size={height} mood={fallbackMood[illustration === 'idle' && low ? 'worry' : illustration]}/>) :
        <Surface pointerEvents="none" accessible={false} scene={scene} style={StyleSheet.absoluteFill}/>}
    </Pressable>
  );
});

const styles = StyleSheet.create({bird: {alignItems: 'center', justifyContent: 'center'}});
