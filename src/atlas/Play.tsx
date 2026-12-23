import React from 'react';
import {Animated, StyleSheet, useWindowDimensions, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {SaveStore} from '../storage/SaveStore';
import {labels, TOTAL} from './catalog';
import {IconButton, Label, scene, shared, Surface, Tap} from './Controls';
import {Icon} from './Icon';
import {Finale, ReactionBar, useIntro} from './ReactionView';
import {Bird} from './Bird';
import {Sky, sky, Title, blue} from './Sky';
import type {Session} from './Session';

const colors = ['#69b7ff', '#227ff5'];
const refillColors = ['#ff914a', '#d95416'];

export function Play({game}: {game: Session}): React.JSX.Element {
  const {width, height} = useWindowDimensions();
  const small = height < 675;
  const opacity = useIntro(game.intro && game.motion, game.serial);
  const {cue, result, combo} = game.reactions;
  const night = SaveStore.data.nightBoard;
  const heartSize = Math.max(23, Math.min(31, width * .076));
  const arrowCount = game.left + (game.left === 1 ? ' arrow remaining' : ' arrows remaining');
  const heartCount = game.run.hearts + (game.run.hearts === 1 ? ' heart left' : ' hearts left');
  const count = game.hintsLeft;
  const browse = () => game.open('levels');
  const tag = [styles.tag, small && styles.smallTag, night && styles.darkTag];
  const tagText = [styles.tagText, night && styles.bright];
  const compact = small && styles.smallTool;
  const icon = small ? 39 : 44;
  const accent = night ? '#7fbaff' : blue;
  const round = !night && sky.round;
  const tools = Math.min(width, 520);
  const buddy = game.companion;
  return (
    <View style={[styles.base, night && styles.midnight]}>
      {!night && <Sky play/>}
      <View style={styles.paper}>
        <View style={[styles.player, small && styles.compact]}>
          <View style={[shared.row, !small && styles.titleRow]}>
            <IconButton icon="back" label="Home" style={round} size={25} onPress={() => game.open('home')} color={accent}/>
            <Tap onPress={browse} style={styles.heading} accessibilityLabel={'Level ' + game.id}>
              {night ? <Label style={[styles.title, styles.bright]}>Level {game.id}</Label>
                : <Title title={'Level ' + game.id} size={game.id > 999 ? 25 : 31}/>}
            </Tap>
            <IconButton icon="settings" label="Settings" style={round} size={25} onPress={() => game.open('options')} color={accent}/>
          </View>
          <Animated.View style={[shared.row, styles.status, {opacity}]}>
            <View style={[styles.side, styles.left]}>
              <View accessible accessibilityLabel={arrowCount} accessibilityLiveRegion="polite" style={tag}>
                <Icon name="arrow" size={16} color={night ? '#eef6ff' : '#505e73'} />
                <Label style={tagText}>{game.left}</Label>
              </View>
            </View>
            <View style={shared.line} accessible accessibilityLabel={heartCount}>
              {[1, 2, 3].map(n => (
                <Icon key={n} name="heart" size={heartSize} color={n > game.run.hearts ? 'lost' : 'live'} />
              ))}
            </View>
            <View style={[styles.side, styles.right]}>
              <View style={[tag, !night && styles.difficulty]}>
                <Label maxFontSizeMultiplier={1.1} style={tagText}>{game.id === 1 ? 'Tutorial' : labels[game.board.grid[2]]}</Label>
              </View>
            </View>
          </Animated.View>
        </View>
        <ReactionBar cue={cue} combo={game.left ? combo : 0} motion={game.motion}
          night={night} message={game.guidance} />
        <View style={styles.stage}>
          <Surface style={shared.full} scene={scene(game, night)} accessible
            accessibilityLabel={'Puzzle board, level ' + game.id + ', ' + game.board.grid[3]}
            accessibilityHint="Tap a clear arrow, hold to inspect, or pinch to zoom." />
        </View>
        <Animated.View style={[styles.tools, small && styles.smallTools, {opacity, width: tools}]}>
          {buddy && <View style={styles.buddy}>
            <Bird width={Math.min(85, tools * .206)} motion={game.motion} active={game.birdActive}
              interactive={game.playable} low={game.run.hearts === 1} signal={game.birdSignal} action={game.birdAction}/>
          </View>}
          <Tap style={[styles.tool, compact]} onPress={() => game.reveal()}
            accessibilityLabel={'Hint, ' + count + ' left'} disabled={!game.playable}>
            <Icon name="bulb" size={icon} />
            <LinearGradient colors={count ? colors : refillColors} style={styles.badge}>
              <Label style={styles.badgeText} maxFontSizeMultiplier={1.05}>{count}</Label>
            </LinearGradient>
          </Tap>
          <Tap style={[styles.tool, compact, game.ruler && styles.selected]} onPress={() => game.measure()}
            accessibilityLabel="Check route" accessibilityState={{selected: game.ruler}} disabled={!game.playable}>
            <Icon name="ruler" size={icon} />
          </Tap>
          <IconButton icon={game.zoomed ? 'fit' : 'magnify'} label={game.zoomed ? 'Reset zoom' : 'Zoom in'}
            size={26} style={[styles.tool, compact]} color={blue} disabled={!game.playable}
            onPress={() => game.setZoom(!game.zoomed)} />
        </Animated.View>
      </View>
      <View style={[shared.row, !night && sky.raised, styles.bottom, small && styles.smallBottom]}>
        <IconButton label="Previous level" icon="back" color={night ? accent : '#4c6a92'} size={22}
          disabled={!game.canEnter(game.id - 1) || !game.playable} onPress={() => { void game.enter(game.id - 1); }} />
        <Tap style={styles.catalog} onPress={browse} accessibilityLabel="All levels">
          <Icon name="grid" size={17} color={accent} />
          <Label style={[styles.number, night && styles.bright]}>{game.id} / {TOTAL}</Label>
        </Tap>
        <IconButton label="Next level" icon="chev" color={night ? accent : '#4c6a92'} size={22}
          disabled={!game.canEnter(game.id + 1) || !game.playable} onPress={() => { void game.enter(game.id + 1); }} />
      </View>
      {game.celebrating && game.motion && result && <Finale title={result.title} />}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {flex: 1, backgroundColor: '#fff'},
  paper: {flex: 1},
  player: {paddingHorizontal: 10, paddingTop: 7, alignSelf: 'center', width: '100%', maxWidth: 670},
  compact: {paddingTop: 3},
  titleRow: {height: 48},
  heading: {height: 48, flexShrink: 1},
  title: {fontSize: 18, letterSpacing: -.55, color: '#0b1529'},
  status: {marginHorizontal: 6, minHeight: 38, marginTop: 3},
  side: {flex: 1},
  left: {alignItems: 'flex-start'},
  right: {alignItems: 'flex-end'},
  tag: {
    borderRadius: 19, backgroundColor: '#fff', borderColor: '#fff', borderWidth: 1.5, elevation: 4, shadowColor: '#136ba2', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingHorizontal: 11, minWidth: 59, minHeight: 33, flexDirection: 'row',
  },
  smallTag: {minHeight: 29, paddingHorizontal: 9},
  difficulty: {backgroundColor: '#ffcf10'},
  tagText: {color: '#09174a', fontFamily: 'sans-serif-black', fontSize: 16, letterSpacing: -.2},
  stage: {flex: 1, overflow: 'hidden'},
  tools: {
    alignItems: 'center', justifyContent: 'space-evenly', flexDirection: 'row', alignSelf: 'center',
    paddingTop: 6, paddingBottom: 19,
  },
  smallTools: {paddingTop: 4, paddingBottom: 12},
  tool: {
    width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', borderWidth: 1,
    borderBottomWidth: 3, borderColor: '#eaf2fb', elevation: 5, shadowColor: '#366699',
  },
  smallTool: {width: 52, height: 52},
  selected: {backgroundColor: '#eaf4ff', borderColor: '#70affd', borderWidth: 2},
  badge: {
    alignItems: 'center', justifyContent: 'center', borderRadius: 14, position: 'absolute',
    top: -6, right: -5, width: 25, height: 25, borderWidth: 1.5, borderColor: '#fff',
  },
  badgeText: {fontSize: 13, color: '#fff'},
  buddy: {marginLeft: -5},
  bottom: {alignSelf: 'center', width: '92%', maxWidth: 510, paddingHorizontal: 8, paddingVertical: 2,
    borderRadius: 27, marginBottom: 10},
  smallBottom: {paddingVertical: 0, marginBottom: 4},
  catalog: {minWidth: 146, minHeight: 44, gap: 10, flexDirection: 'row'},
  number: {color: '#061550', fontFamily: 'sans-serif-black', fontSize: 17},
  midnight: {backgroundColor: '#10213b'},
  darkTag: {backgroundColor: '#1c3455', borderColor: '#264361'},
  bright: {color: '#eef6ff'},
});
