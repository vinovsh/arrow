import React from 'react';
import {Image, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, {Defs, G, LinearGradient as Gradient, Path, Stop, Text as Letter} from 'react-native-svg';
import {IconButton, Label, shared, Tap} from './Controls';
import {Icon} from './Icon';
import type {IconName} from './Icon';
import {avatars} from './profile';
import type {Avatar} from './profile';

export const ink = '#061550';
export const blue = '#0969f7';
export const gloss = ['#28c5ff', '#008fff', '#0465ff', '#064cde'];
const art = require('./art/sky.png');
const faces = require('./art/avatars.png');
// All sizes are in source pixels. Only the visible sprite participates in layout.
const rects = {
  logo: [139, 62, 744, 381],
  joy: [265, 472, 496, 439],
  flying: [110, 915, 810, 617],
};

export const Sprite = React.memo(function Sprite({kind, width}: {kind: keyof typeof rects; width: number}) {
  const [x, y, w, h] = rects[kind];
  const k = width / w;
  return (
    <View accessible={false} pointerEvents="none" style={[s.clip, {width, height: h * k}]}>
      <Image source={art} resizeMode="stretch" fadeDuration={0} accessible={false}
        style={{width: 1024 * k, height: 1536 * k, top: -y * k, left: -x * k}} />
    </View>
  );
});

export const Portrait = React.memo(function Portrait({avatar, size}: {avatar: Avatar; size: number}) {
  const index = Math.max(0, avatars.indexOf(avatar));
  const k = size / 405;
  const x = [224, 665, 1108, 1550][index % 4];
  const y = index < 4 ? 226 : 661;
  return (
    <View style={[s.clip, {width: size, height: size, borderRadius: size / 2}]} pointerEvents="none">
      <Image accessible={false} source={faces} resizeMode="stretch" fadeDuration={0}
        style={{width: 1774 * k, height: 887 * k, left: size / 2 - x * k, top: size / 2 - y * k}}/>
    </View>
  );
});

const rays = Array.from({length: 22}, (_, i) => (
  <Path key={i} d="M180 165L146 -180H210Z" fill="#ffffff" fillOpacity=".12"
    transform={'rotate(' + (i * 360 / 22) + ' 180 165)'}/>
));
const stars = [[35, 148, .72], [302, 88, .83], [92, 41, .65], [253, 33, .42], [328, 175, .5]];
const bank = 'M-10 42Q22 34 37 58Q65 49 79 73Q103 58 121 82Q148 72 159 95Q180 82 204 92Q227 62 250 73Q261 45 289 52Q306 28 337 39Q357 27 375 34V135H-10Z';

// The chrome stays outside the native hit area. Nothing here captures gestures.
export const Sky = React.memo(function Sky({play = false, splash = false, home = false}: {
  play?: boolean; splash?: boolean; home?: boolean;
}) {
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <LinearGradient style={s.full} colors={play ? ['#fff', '#fff', '#fff', '#fff', '#bcecff'] : splash ? ['#007ff7', '#17bbff', '#0761ea'] : home ?
        ['#bdecff', '#effbff', '#6dceff', '#f7fdff'] : ['#fff', '#f1fbff', '#c5efff']} />
      <View style={[s.sky, play && s.brief, (splash || home) && s.cloudless]}>
        {!splash && !home && <LinearGradient colors={['#0499fa', '#56d2ff', '#e8faff', '#fff']}
          style={StyleSheet.absoluteFill} />}
        <Svg viewBox="0 0 360 260" width="100%" height="100%" preserveAspectRatio="none">
          <G>{rays}</G>
          {stars.map(([x, y, n]) => <Path key={x} transform={'translate('+x+' '+y+') scale('+n+')'}
            d="M0 -12Q1.5 -1 9 0Q1 2 0 12Q-2 1 -9 0Q-2 -1 0 -12" fill="#ffe000" stroke="white" strokeWidth="1"/>)}
          {!splash && !home && <Path d="M0 120Q23 91 51 114Q79 96 94 136Q140 129 161 172Q194 146 221 163Q257 108 298 128Q321 82 360 99V260H0Z" fill="white" opacity=".44"/>}
        </Svg>
      </View>
      {splash ? <Svg width="100%" height="100%" viewBox="0 0 360 740" preserveAspectRatio="none" style={s.fill}>
        <G stroke="#fff" opacity=".27" fill="none" strokeWidth="5" strokeLinejoin="round">
          <Path d="M-4 60H64V116H147m-12 -12 12 12-12 12M327 -6V95H282V143m-12-12 12 12 12-12M-5 568H55V518m-12 12 12-12 12 12M366 610H302V570H258m12-12-12 12 12 12M30 746V690H98m-12-12 12 12-12 12"/>
        </G>
      </Svg> : <View style={[s.clouds, play && s.low, home && s.high]}>
        <Svg width="100%" height="100%" viewBox="0 0 360 132" preserveAspectRatio="none">
          <Defs><Gradient id="mist" x2="0" y2="1"><Stop offset="0" stopColor="white"/><Stop offset="1" stopColor="#a8e6ff"/></Gradient></Defs>
          <Path d={bank} fill="white" opacity=".63" transform="translate(0 -25)"/>
          <Path d={bank} fill="url(#mist)" stroke="white" strokeWidth=".9"/>
          <Path d={bank} fill="url(#mist)" transform="translate(360 32) scale(-1 1)" stroke="white" strokeWidth="1"/>
        </Svg>
      </View>}
    </View>
  );
});

export function Title({title, size = 34}: {title: string; size?: number}) {
  const width = Math.ceil(title.length * size * .65 + 14);
  const height = Math.ceil(size * 1.5);
  const text = {x: width / 2, fontFamily: 'sans-serif-black', fontSize: size, fontWeight: '900' as const,
    fontStyle: 'italic' as const, textAnchor: 'middle' as const, strokeLinejoin: 'round' as const};
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={title} style={[s.title, {width, height}]}>
      <Svg width="100%" height="100%" viewBox={'0 0 '+width+' '+height}>
        <Letter {...text} y={size * 1.17} fill="#037fea" stroke="#037fea" strokeWidth={size * .2}>{title}</Letter>
        <Letter {...text} y={size * 1.05} fill={ink} stroke={ink} strokeWidth={size * .2}>{title}</Letter>
        <Letter {...text} y={size * 1.05} fill="white" stroke="white" strokeWidth=".45">{title}</Letter>
      </Svg>
    </View>
  );
}

export function SkyHeader({title, back, right}: {title: string; back: () => void; right?: React.ReactNode}) {
  return (
    <View style={[shared.row, s.header]}>
      <IconButton icon="back" label="Back" onPress={back} style={sky.round} color={blue} />
      <Title title={title} size={title.length > 8 ? 29 : 36}/>
      <View style={s.right}>{right}</View>
    </View>
  );
}

export function Primary({title, icon, onPress, disabled, small = false}: {
  title: string; icon: IconName; onPress: () => void; disabled?: boolean; small?: boolean;
}) {
  return (
    <Tap accessibilityLabel={title} disabled={disabled} onPress={onPress} style={[sky.raised, s.primary, small && s.small]}>
      <LinearGradient colors={gloss} style={StyleSheet.absoluteFill}/>
      <View style={s.shine}/>
      <Icon name={icon} color="white" size={small ? 22 : 28}/>
      <Label style={[s.cta, small && s.quiet]} maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit>{title}</Label>
    </Tap>
  );
}

const shadow = {elevation: 6, shadowColor: '#0067ba'};
export const sky = StyleSheet.create({
  round: {...shadow, width: 44, height: 44, backgroundColor: 'white', borderRadius: 22, borderColor: '#ccedff', borderBottomWidth: 2},
  raised: {...shadow, backgroundColor: 'white', borderRadius: 22, borderColor: '#c6e9ff', borderWidth: 1, borderBottomWidth: 3},
  heavy: {fontFamily: 'sans-serif-black', color: ink, letterSpacing: -.5},
  bounds: {width: '100%', maxWidth: 510, alignSelf: 'center', paddingHorizontal: 16},
  badge: {width: 24, height: 24, borderRadius: 12, backgroundColor: '#17bb49', borderWidth: 2, borderColor: '#fff',
    position: 'absolute', bottom: 0, right: -1, alignItems: 'center', justifyContent: 'center'},
});
const s = StyleSheet.create({
  full: {flex: 1},
  fill: {...StyleSheet.absoluteFillObject},
  sky: {position: 'absolute', top: 0, width: '100%', height: 280},
  brief: {height: 156},
  cloudless: {height: '83%'},
  clouds: {position: 'absolute', bottom: 0, width: '100%', height: '32%'},
  high: {height: '43%'},
  low: {height: 180},
  clip: {overflow: 'hidden'},
  title: {flexShrink: 1, alignItems: 'center'},
  header: {minHeight: 67, width: '100%', paddingVertical: 6},
  right: {width: 44, alignItems: 'center', justifyContent: 'center'},
  primary: {width: '100%', borderRadius: 42, height: 70, overflow: 'hidden', borderColor: '#0460ed',
    borderBottomWidth: 5, backgroundColor: '#006af5', flexDirection: 'row', gap: 10},
  small: {height: 55},
  shine: {position: 'absolute', top: 2, left: 12, right: 12, height: '70%', borderTopWidth: 2,
    borderRadius: 40, borderColor: '#aeffff99'},
  cta: {fontFamily: 'sans-serif-black', color: '#fff', fontSize: 30, letterSpacing: -.8, flexShrink: 1},
  quiet: {fontSize: 21},
});
