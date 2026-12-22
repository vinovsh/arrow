import React, {useEffect, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import Svg, {Circle, Defs, Ellipse, G, LinearGradient, Path, Stop} from 'react-native-svg';
import {Confetti} from '../components/Confetti';
import {Label} from './Controls';
import type {Cue, Mood} from './GameReactionManager';

const eyes: Record<Mood, string> = {
  happy: 'M19 34Q23 28 27 34M37 34Q41 28 45 34',
  excited: 'M19 30L26 33L19 36M45 30L38 33L45 36',
  surprised: 'M19 25Q23 22 27 25M37 25Q41 22 45 25',
  confused: 'M18 26L26 28M37 26Q42 22 45 25',
  thinking: 'M18 29L26 26M38 26L46 29',
  celebrating: 'M18 34Q23 25 28 34M36 34Q41 25 46 34',
  encouraging: 'M18 26Q22 24 26 26M37 34Q41 29 46 33',
};

// Hand-drawn sky-blue hatchling. The little gold crest echoes an arrowhead.
export const Companion = React.memo(function Companion({mood, size}: {mood: Mood; size: number}) {
  const cheers = mood === 'celebrating' || mood === 'excited';
  const puzzled = mood === 'confused' || mood === 'thinking';
  const round = puzzled || mood === 'surprised';
  return (
    <Svg viewBox="0 0 64 64" width={size} height={size} accessible={false}>
      <Defs>
        <LinearGradient id="sky" x1="0" x2=".2" y1="0" y2="1">
          <Stop offset="0" stopColor="#65eaff"/><Stop offset=".6" stopColor="#239bff"/>
          <Stop offset="1" stopColor="#3867ef"/>
        </LinearGradient>
      </Defs>
      <Ellipse cx="32" cy="58" rx="16" ry="3" fill="#4d83cf" opacity=".13"/>
      <Path d="M20 52Q13 59 25 58L29 54M44 52Q51 59 39 58L35 54" fill="#ffac30"/>
      <Path d={cheers ? 'M14 40Q-2 32 3 22Q9 21 17 31M50 40Q66 32 61 22Q55 21 47 31' :
        'M14 31Q-2 42 6 46Q13 46 17 42M50 31Q66 42 58 46Q51 46 47 42'}
        stroke="#187ce7" strokeWidth="2" fill="#40c4fc"/>
      <Path d="M9 36C9 4 55 4 55 36Q56 56 32 56Q8 56 9 36Z" fill="url(#sky)" stroke="#2072df" strokeWidth="1.4"/>
      <Path d="M23 17Q22 7 35 3Q34 8 31 10L43 7Q42 17 29 19Z" fill="#ffcc47" stroke="#f29b29" strokeWidth="1.4" strokeLinejoin="round"/>
      <Path d="M14 36C15 21 26 20 32 25C38 20 49 21 50 36Q51 52 32 52Q13 52 14 36Z" fill="#f6fdff"/>
      <G stroke="#082b61" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <Path d={eyes[mood]}/>
      </G>
      {(round || mood === 'encouraging') && (
        <G fill="#062255">
          <Ellipse cx={puzzled ? 21 : 23} cy="34" rx="3.2" ry={puzzled ? 3.6 : 4.5}/>
          <Circle cx={puzzled ? 20 : 22} cy="32.2" r="1.15" fill="#fff"/>
          {round && <G>
            <Ellipse cx={puzzled ? 39 : 41} cy="34" rx="3.2" ry={puzzled ? 3.6 : 4.5}/>
            <Circle cx={puzzled ? 38 : 40} cy="32.2" r="1.15" fill="#fff"/>
          </G>}
        </G>
      )}
      <Ellipse cx="19" cy="40" rx="3.6" ry="2" fill="#ff9b9b"/>
      <Ellipse cx="45" cy="40" rx="3.6" ry="2" fill="#ff9b9b"/>
      {mood === 'surprised' ? <Ellipse cx="32" cy="42" rx="3.3" ry="4" fill="#ff883e"/> :
        <Path d={cheers ? 'M26 38Q32 35 38 38Q32 51 26 38Z' : 'M27 39Q32 35 37 39L32 43Z'}
          fill="#ffb62d" stroke="#e88223" strokeWidth="1.25" strokeLinejoin="round"/>}
      {puzzled && <Path d="M42 51Q31 52 32 45Q33 42 39 45L47 47" fill="#48c8ff" stroke="#2484ef" strokeWidth="1.3"/>}
      {cheers && <Path d="M53 5L55 11L61 13L55 15L53 21L51 15L45 13L51 11Z" fill="#ffbe24"/>}
    </Svg>
  );
});

function useEntrance(visible: boolean, motion: boolean, token: number | string, life: number) {
  const fade = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!visible) return;
    fade.setValue(motion ? 0 : 1);
    pop.setValue(motion ? .1 : 1);
    const spring = Animated.spring(pop, {toValue: 1, speed: 23, bounciness: 9, useNativeDriver: true});
    if (motion) spring.start();
    const sequence = Animated.sequence([
      Animated.timing(fade, {toValue: 1, duration: motion ? 130 : 0, useNativeDriver: true}),
      Animated.delay(life - (motion ? 320 : 0)),
      Animated.timing(fade, {toValue: 0, duration: motion ? 190 : 0, useNativeDriver: true}),
    ]);
    sequence.start();
    return () => { spring.stop(); sequence.stop(); };
  }, [visible, motion, token, life, fade, pop]);
  return {fade, pop};
}

interface Props {
  cue: Cue | null;
  message: string;
  companion: boolean;
  motion: boolean;
  combo: number;
  night: boolean;
}

// The rail is always the same height. Neither the prompt nor the streak can move a tap target.
export const ReactionBar = React.memo(function ReactionBar({cue, message, companion, motion, combo, night}: Props) {
  const active = cue && cue.kind !== 'complete' ? cue : null;
  const text = message || active?.text || '';
  const mood = message ? 'thinking' : active?.mood ?? 'happy';
  const strong = active && (active.kind === 'milestone' || active.kind === 'achievement') && !message;
  const warn = mood === 'confused' || mood === 'surprised';
  const {fade, pop} = useEntrance(!!text && !message, motion, message || active?.key || 0, strong ? 1450 : 1150);
  const tilt = mood === 'confused' || mood === 'thinking' ? -13 : mood === 'surprised' ? 11 : 0;
  const alpha = message ? 1 : fade;
  const steps = !message && motion;
  const points = active?.percent;
  return (
    <View style={s.rail} pointerEvents="none">
      {!!text && (
        <Animated.View style={[s.row, {opacity: alpha}, steps && {transform: [
          {translateY: pop.interpolate({inputRange: [0, 1], outputRange: [8, 0]})},
          {scale: pop.interpolate({inputRange: [0, 1], outputRange: [.82, 1]})},
        ]}]}>
          {companion && <Animated.View style={steps ? {transform: [
            {rotate: pop.interpolate({inputRange: [0, 1], outputRange: ['-20deg', tilt + 'deg']})},
            {scale: pop.interpolate({inputRange: [0, 1], outputRange: [.4, 1]})},
          ]} : undefined}><Companion size={40} mood={mood}/></Animated.View>}
          <View style={[s.bubble, strong ? s.strong : warn ? s.warn : night && s.night]}>
            {companion && <View style={[s.tail, strong ? s.strong : warn ? s.warn : night && s.night]} />}
            <Label style={[s.words, (strong || (night && !warn)) && s.light, warn && s.alert]}
              numberOfLines={2} adjustsFontSizeToFit maxFontSizeMultiplier={1.05} accessibilityLiveRegion="polite">
              {strong && points ? points + '%  ' : ''}{text}
            </Label>
          </View>
        </Animated.View>
      )}
      {combo >= 3 && <View style={[s.streak, combo >= 8 && s.hot, combo >= 15 && s.gold]}
        accessible accessibilityLabel={'Combo ' + combo}>
        <Label style={[s.multiplier, combo >= 15 && s.dark]} maxFontSizeMultiplier={1.05}>×{combo}</Label>
      </View>}
    </View>
  );
});

export function Finale({title, companion}: {title: string; companion: boolean}) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const sequence = Animated.sequence([
      Animated.delay(135),
      Animated.spring(progress, {toValue: 1, speed: 19, bounciness: 9, useNativeDriver: true}),
    ]);
    sequence.start();
    return () => sequence.stop();
  }, [progress]);
  return (
    <View style={s.finale} pointerEvents="none">
      <Confetti count={24} startDelayMs={90}/>
      <Animated.View style={[s.medal, {opacity: progress.interpolate({inputRange: [0, .6], outputRange: [0, 1],
        extrapolate: 'clamp'}), transform: [{scale: progress}]}]}>
        {companion && <Companion mood="celebrating" size={88}/>}
        <Label style={s.finishTitle}>{title}</Label>
      </Animated.View>
    </View>
  );
}

// The board becomes interactive on its first frame, including during the entrance.
export function useIntro(intro: boolean, serial: number) {
  const opacity = useRef(new Animated.Value(intro ? 0 : 1)).current;
  useEffect(() => {
    if (!intro) { opacity.setValue(1); return; }
    opacity.setValue(0);
    const animation = Animated.timing(opacity, {toValue: 1, duration: 225, delay: 585,
      easing: Easing.out(Easing.quad), useNativeDriver: true});
    animation.start();
    return () => animation.stop();
  }, [intro, serial, opacity]);
  return opacity;
}

const s = StyleSheet.create({
  rail: {height: 42, flexDirection: 'row', alignItems: 'center', alignSelf: 'center', width: '100%',
    maxWidth: 675, paddingHorizontal: 13, gap: 5},
  row: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7},
  bubble: {flexShrink: 1, backgroundColor: '#e8f3ff', paddingHorizontal: 11, paddingVertical: 5, borderRadius: 14},
  tail: {position: 'absolute', top: '50%', left: -3, marginTop: -4, width: 9, height: 9,
    transform: [{rotate: '45deg'}], backgroundColor: '#e8f3ff'},
  strong: {backgroundColor: '#126ce0'}, warn: {backgroundColor: '#fff0de'}, night: {backgroundColor: '#24416b'},
  words: {fontSize: 14, color: '#135ab4', lineHeight: 16}, light: {color: 'white'}, alert: {color: '#994409'},
  streak: {marginLeft: 'auto', paddingHorizontal: 11, paddingVertical: 5, borderRadius: 15, backgroundColor: '#217bed'},
  hot: {backgroundColor: '#7452e7'}, gold: {backgroundColor: '#ffcb46'},
  multiplier: {color: 'white', fontSize: 15, letterSpacing: -.3}, dark: {color: '#583805'},
  finale: {...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center'},
  medal: {alignItems: 'center', gap: 8, maxWidth: '95%'},
  finishTitle: {fontSize: 23, color: 'white', backgroundColor: '#1064df', paddingHorizontal: 21,
    paddingVertical: 11, borderRadius: 22, textAlign: 'center', overflow: 'hidden'},
});
