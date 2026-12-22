import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, {Path} from 'react-native-svg';
import {StarRow} from '../components/StarRow';
import {formatTime} from './GameReactionManager';
import {Confetti} from '../components/Confetti';
import {SaveStore} from '../storage/SaveStore';
import {TOTAL} from './catalog';
import {Action, IconButton, Label, Miniature, shared, Tap} from './Controls';
import {Icon} from './Icon';
import {HINT_REWARD} from './Session';
import type {Option, Session} from './Session';

const options: [Option, string][] = [
  ['soundEnabled', 'Game sounds'],
  ['celebrations', 'Celebration sounds'],
  ['musicEnabled', 'Music'],
  ['vibrationEnabled', 'Haptic feedback'],
  ['companion', 'Mascot reactions'],
  ['motion', 'Animations'],
  ['nightBoard', 'Midnight board'],
];

export function Panel({game}: {game: Session}): React.JSX.Element {
  const retry = () => { void game.enter(game.id, true); };
  const ad = game.busy ? 'Loading…' : 'Watch ad for ' + (game.panel === 'failed' ? '1 heart' : HINT_REWARD + ' hints');
  const reward = game.canReward && <Action title={ad} disabled={game.busy} onPress={() => { void game.reward(); }} />;
  return (
    <View style={s.overlay}>
      <Pressable style={StyleSheet.absoluteFill} accessible={false}
        onPress={game.panel === 'failed' ? undefined : game.close} />
      <View style={s.sheet}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.panel}>
          {game.panel === 'options' && (
            <>
              <Label style={s.title}>Settings</Label>
              <IconButton icon="close" label="Close settings" color="#65758e" style={s.dismiss} onPress={game.close} />
              {options.map(([key, title]) => {
                const value = key === 'motion' || key === 'companion' || key === 'celebrations' ? game[key] : SaveStore.data[key];
                return (
                  <Tap accessibilityRole="switch" accessibilityLabel={title} key={key}
                    accessibilityState={{checked: value}} style={s.option} onPress={() => game.toggle(key)}>
                    <Label>{title}</Label>
                    <View pointerEvents="none">
                      <Switch value={value} trackColor={{true: '#167df3', false: '#c7d3e1'}} thumbColor="#fff" />
                    </View>
                  </Tap>
                );
              })}
              <View style={s.help}>
                <Label regular style={s.copy}>Tap anywhere on an arrow to send it out. A blocked tap costs one heart.</Label>
                <Label regular style={s.copy}>Hold an arrow or use the ruler to check its path for free. Levels 1–10 start with 3 hints. Later levels start with 1.</Label>
                <Label regular style={s.copy}>Tap the magnifier or pinch to zoom. Drag to move the board.</Label>
              </View>
              <Action title={game.fromHome ? 'Done' : 'Resume'} onPress={game.close} />
              {game.fromHome
                ? <Action title="Player profile" icon="edit" quiet onPress={() => game.open('profile')} />
                : <Action title="Restart level" icon="restart" quiet onPress={() => game.open('restart')} />}
              <View style={[shared.row, s.links]}>
                <Tap style={s.link} onPress={() => game.open('rank')}><Label style={s.smaller}>Leaderboard</Label></Tap>
                <Tap style={s.link} onPress={() => { void game.privacy(); }}><Label style={s.smaller}>Ad privacy</Label></Tap>
              </View>
            </>
          )}
          {game.panel === 'restart' && (
            <>
              <Label style={s.title}>Restart this level?</Label>
              <Label regular style={s.sub}>Restart with 3 hearts and {game.id <= 10 ? '3 free hints' : '1 free hint'}. Your moves on this board will be cleared.</Label>
              <Action title="Restart" onPress={retry} />
              <Action title="Keep playing" quiet onPress={() => game.open('play')} />
            </>
          )}
          {game.panel === 'failed' && (
            <>
              <Icon name="heart" size={62} />
              <Label style={s.title}>Out of hearts</Label>
              <Label regular style={s.sub}>You cleared {game.run.gone.length} of {game.board.paths.length} arrows. Hold any arrow to check its route before you tap.</Label>
              {reward}
              <Action title="Try again" icon="restart" quiet={game.canReward} disabled={game.busy} onPress={retry} />
              <Action title="All levels" quiet disabled={game.busy} onPress={() => game.open('levels')} />
            </>
          )}
          {game.panel === 'hint' && (
            <>
              <Icon name="bulb" size={62} />
              <Label style={s.title}>Out of hints</Label>
              <Label regular style={s.sub}>You can still hold an arrow or use the ruler to check its path for free.</Label>
              {reward}
              <Action title="Keep playing" quiet={game.canReward} disabled={game.busy} onPress={game.close} />
            </>
          )}
          {!!game.message && <Label style={s.notice} accessibilityLiveRegion="polite">{game.message}</Label>}
        </ScrollView>
      </View>
    </View>
  );
}

const beams = Array.from({length: 20}, (_, i) => (
  <Path key={i} d="M50 40 L36 -125 L62 -125 Z" fill="#ffffff" fillOpacity={.055}
    transform={'rotate(' + i * 18 + ' 50 40)'} />
));

export function Victory({game}: {game: Session}): React.JSX.Element {
  const {height, width} = useWindowDimensions();
  const side = Math.min(190, Math.max(92, height * .205), width * .54);
  const result = game.reactions.result;
  const reveal = useRef(new Animated.Value(game.motion ? 0 : 1)).current;
  useEffect(() => {
    if (!game.motion) { reveal.setValue(1); return; }
    const animation = Animated.timing(reveal, {toValue: 1, duration: 290, useNativeDriver: true});
    animation.start();
    return () => animation.stop();
  }, [game.motion, reveal]);
  const target = game.canEnter(game.id + 1) ? game.id + 1 : game.current;
  const next = game.id < TOTAL || game.records.size < TOTAL;
  const browse = () => game.open('levels');
  const stats = [
    ['Time', result ? formatTime(result.elapsed) + (result.timed ? '' : '+') : '—'],
    ['Moves', result?.moves ?? game.board.paths.length], ['Best combo', result?.longest ?? 0],
  ];
  return (
    <Animated.View style={[s.win, {opacity: reveal}]}>
    <LinearGradient style={s.win} colors={['#1375ee', '#24b6fb', '#0b66e5']}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">{beams}</Svg>
      </View>
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        <Label style={shared.white}>Level {game.id}{result?.best ? '  ·  New best score!' : ''}</Label>
        <Label maxFontSizeMultiplier={1.12} style={s.congrats}>
          {game.records.size === TOTAL ? 'All 4,000 cleared!' : 'Level Completed!'}
        </Label>
        {result && <View accessible accessibilityLabel={result.stars + ' of 3 stars'}>
          <StarRow stars={result.stars} animate={game.motion} size={37} silent />
        </View>}
        <View style={[s.memory, {width: side, height: side}]}><Miniature id={game.id} /></View>
        <View style={s.results}>
          {stats.map(([name, value], index) => (
            <View key={name} style={[s.stat, index > 0 && s.divider]}>
              <Label regular style={s.caption}>{name}</Label>
              <Label style={s.value}>{value}</Label>
            </View>
          ))}
        </View>
        <Label style={s.secondary}>{game.board.paths.length} arrows  ·  {game.run.hearts}/3 hearts  ·  {game.run.hintsUsed} {game.run.hintsUsed === 1 ? 'hint' : 'hints'} used</Label>
        {result && result.badges.length > 0 && <View style={s.badges}>
          {result.badges.map(badge => <View key={badge} style={s.award}><Label style={s.awardText}>{badge}</Label></View>)}
        </View>}
        <Tap style={s.advance} accessibilityLabel={next ? 'Next level' : 'Browse all levels'}
          onPress={() => next ? void game.enter(target) : browse()}>
          <Label style={s.next}>{next ? 'Next level · ' + target : 'Browse all levels'}</Label>
          <Icon name="go" size={21} />
        </Tap>
        <Tap style={s.again} onPress={next ? browse : () => { void game.enter(game.id, true); }}>
          <Label style={shared.white}>{next ? 'All levels' : 'Play again'}</Label>
        </Tap>
      </ScrollView>
      {game.motion && <Confetti count={30} />}
    </LinearGradient>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  overlay: {...StyleSheet.absoluteFillObject, zIndex: 10, backgroundColor: '#06173560', padding: 18, alignItems: 'center', justifyContent: 'center'},
  sheet: {width: '100%', maxWidth: 365, maxHeight: '100%', borderRadius: 27, elevation: 10, shadowColor: '#10335d', backgroundColor: '#fff'},
  panel: {alignItems: 'center', paddingHorizontal: 22, paddingVertical: 20},
  dismiss: {position: 'absolute', top: 13, right: 10},
  title: {fontSize: 24, letterSpacing: -.8, marginBottom: 12, marginTop: 5, textAlign: 'center'},
  option: {
    flexDirection: 'row', justifyContent: 'space-between', minHeight: 42,
    width: '100%', borderBottomWidth: 1, borderColor: '#e9eff7', paddingHorizontal: 2,
  },
  sub: {fontSize: 15, color: '#566782', lineHeight: 22, textAlign: 'center', marginBottom: 14},
  help: {backgroundColor: '#f2f7fd', width: '100%', padding: 14, marginVertical: 12, borderRadius: 16, gap: 8},
  copy: {color: '#526883', fontSize: 14, lineHeight: 19},
  links: {width: '100%', borderTopWidth: 1, borderTopColor: '#e9eff7', marginTop: 4},
  link: {minHeight: 41, paddingHorizontal: 6},
  smaller: {fontSize: 14, color: '#45638a'},
  notice: {fontSize: 14, textAlign: 'center', marginTop: 10, color: '#685422'},
  win: {...StyleSheet.absoluteFillObject},
  body: {
    flexGrow: 1, width: '86%', maxWidth: 375, alignSelf: 'center', alignItems: 'center',
    justifyContent: 'space-evenly', paddingVertical: 16, gap: 7,
  },
  secondary: {fontSize: 13, color: '#ffffff', textAlign: 'center'},
  badges: {flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 5},
  award: {borderRadius: 12, backgroundColor: '#fff2bd', paddingHorizontal: 10, paddingVertical: 5},
  awardText: {fontSize: 12, color: '#794b06'},
  congrats: {fontSize: 30, letterSpacing: -1, textAlign: 'center', color: '#fff'},
  memory: {backgroundColor: 'white', padding: 16, borderRadius: 18, elevation: 7, shadowColor: '#08458d', marginVertical: 9},
  results: {flexDirection: 'row', borderRadius: 18, backgroundColor: '#ffffff24', width: '100%', paddingVertical: 14},
  stat: {flex: 1, gap: 5, alignItems: 'center'},
  divider: {borderLeftWidth: 1, borderLeftColor: '#ffffff44'},
  caption: {color: 'white', fontSize: 14, textAlign: 'center'},
  value: {color: 'white', fontSize: 20},
  advance: {height: 56, borderRadius: 28, backgroundColor: '#fff', width: '100%', flexDirection: 'row', gap: 9, marginTop: 14},
  next: {color: '#167df3', fontSize: 17},
  again: {minHeight: 44, paddingHorizontal: 18},
});
