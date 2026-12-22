import React, {useEffect, useRef} from 'react';
import {Animated, Easing, StyleSheet, useWindowDimensions, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {IconButton, Label, shared, Tap} from './Controls';
import {Icon} from './Icon';
import {blue, Portrait, Primary, Sky, sky, Sprite} from './Sky';
import type {Session} from './Session';

export function Splash({game, finish}: {game: Session; finish: () => void}) {
  const {width, height} = useWindowDimensions();
  const size = Math.min(445, width * .89, height * .54);
  const fill = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const ready = game.ready;
  const motion = game.motion;
  useEffect(() => {
    if (!ready) return;
    if (!motion) { finish(); return; }
    const intro = Animated.parallel([
      Animated.spring(lift, {toValue: 1, speed: 15, bounciness: 9, useNativeDriver: true}),
      Animated.timing(fill, {toValue: 1, duration: 1060, easing: Easing.out(Easing.quad), useNativeDriver: true}),
    ], {stopTogether: false});
    const timer = setTimeout(finish, 1270);
    intro.start();
    return () => { intro.stop(); clearTimeout(timer); };
  }, [fill, lift, ready, motion, finish]);
  return (
    <View style={[shared.full, shared.center]} accessible accessibilityLabel="Arrow Escape loading">
      <Sky splash/>
      <Animated.View style={{transform: [
        {translateY: lift.interpolate({inputRange: [0, 1], outputRange: [26, 0]})},
        {scale: lift.interpolate({inputRange: [0, 1], outputRange: [.76, 1]})},
      ]}}><Sprite kind="joy" width={size * .67}/></Animated.View>
      <Sprite kind="logo" width={size}/>
      <View style={s.loading}>
        <View style={[s.track, {width: size * .74}]}>
          <Animated.View style={[s.fill, {transform: [{translateX: fill.interpolate({
            inputRange: [0, 1], outputRange: [-size * .74, 0],
          })}]}]}>
            <LinearGradient style={shared.full} colors={['#fffc8a', '#ffcf00', '#ffad00']}/>
          </Animated.View>
        </View>
        <Label style={s.loadingLabel}>Loading…</Label>
      </View>
    </View>
  );
}

export function Home({game}: {game: Session}): React.JSX.Element {
  const {width, height} = useWindowDimensions();
  const w = Math.min(510, width);
  const compact = height < 666;
  const size = Math.min(w * .95, Math.max(142, (height - (compact ? 270 : 315)) * .87));
  const level = game.continueId;
  const {name, avatar} = game.profile;
  const float = useRef(new Animated.Value(0)).current;
  const motion = game.motion && game.panel === 'home';
  useEffect(() => {
    if (!motion) { float.setValue(0); return; }
    const smooth = Easing.inOut(Easing.sin);
    // A single lift and settle keeps accessibility services and the GPU idle afterwards.
    const bob = Animated.sequence([1, 0].map(toValue =>
      Animated.timing(float, {toValue, duration: 800, easing: smooth, isInteraction: false, useNativeDriver: true})));
    bob.start();
    return () => bob.stop();
  }, [motion, float]);
  return (
    <View style={shared.full}>
      <Sky home/>
      <View style={[shared.full, sky.bounds, s.content]}>
        <View style={[shared.row, s.head]}>
          <Tap style={[sky.raised, shared.line, s.profile]} accessibilityLabel={'Player profile, '+name+', '+avatar}
            onPress={() => game.open('profile')}>
            <Portrait size={38} avatar={avatar}/>
            <Label style={[sky.heavy, s.name]} numberOfLines={1}>{name}</Label>
            <Icon name="edit" size={15}/>
          </Tap>
          <IconButton icon="settings" label="Settings" color={blue} size={25} style={sky.round}
            onPress={() => game.open('options')} />
        </View>
        <View accessible accessibilityRole="header" accessibilityLabel="Arrow Escape">
          <Sprite kind="logo" width={size * .72}/>
        </View>
        <Animated.View style={{transform: [{translateY: float.interpolate({inputRange: [0, 1], outputRange: [5, -6]})}]}}>
          <Sprite kind="flying" width={size}/>
        </Animated.View>
        <View style={[s.actions, compact && s.tight]}>
          <Label style={[sky.heavy, s.level]} maxFontSizeMultiplier={1.12}>Level {level}</Label>
          <Primary title="Continue" icon="play" small={compact} onPress={() => { void game.enter(level); }}/>
          <View style={[shared.line, s.links]}>
            <Tap style={[sky.raised, s.link, shared.line]} accessibilityLabel="Levels" onPress={() => game.open('levels')}>
              <Icon name="grid" size={22} color={blue}/><Label style={sky.heavy}>Levels</Label>
            </Tap>
            <Tap style={[sky.raised, s.link, shared.line, s.rank]} accessibilityLabel="Leaderboard" onPress={() => game.open('rank')}>
              <Icon name="trophy" size={24}/><Label style={[sky.heavy, s.fit]} numberOfLines={1} adjustsFontSizeToFit>Leaderboard</Label>
            </Tap>
          </View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  content: {alignItems: 'center', justifyContent: 'space-evenly', paddingBottom: 11},
  head: {width: '100%', minHeight: 52},
  profile: {paddingVertical: 3, paddingLeft: 3, paddingRight: 13, borderRadius: 28, maxWidth: '75%'},
  name: {flexShrink: 1, fontSize: 16},
  loading: {position: 'absolute', bottom: '9%', alignItems: 'center', gap: 9},
  loadingLabel: {fontFamily: 'sans-serif-black', color: 'white', fontSize: 16},
  track: {borderRadius: 14, height: 20, borderWidth: 2.5, borderColor: 'white', overflow: 'hidden', backgroundColor: '#56a9fa'},
  fill: {flex: 1, overflow: 'hidden', borderRadius: 10},
  actions: {width: '100%', alignItems: 'center', paddingHorizontal: 7, gap: 14},
  tight: {gap: 7},
  level: {fontSize: 32},
  links: {width: '100%', gap: 11},
  link: {height: 55, borderRadius: 18, paddingHorizontal: 7, flex: 1},
  rank: {flex: 1.25},
  fit: {flexShrink: 1},
});
