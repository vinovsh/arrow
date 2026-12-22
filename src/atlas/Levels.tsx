import React, {useRef, useState} from 'react';
import {Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, {Defs, LinearGradient as Gradient, Path, Stop} from 'react-native-svg';
import {blue, gloss, Primary, Sky, sky, SkyHeader, Sprite} from './Sky';
import {BOOK, PAGE, TOTAL} from './catalog';
import {IconButton, Label, shared, Tap} from './Controls';
import {Icon} from './Icon';
import type {Session} from './Session';

function range(index: number, size: number) {
  return 'Levels ' + (index * size + 1) + '–' + Math.min((index + 1) * size, TOTAL);
}

function GroupPicker({size, page, pick, close}: {
  size: number; page: number; pick: (page: number) => void; close: () => void;
}) {
  const start = size === BOOK ? 0 : Math.floor(page * PAGE / BOOK) * (BOOK / PAGE);
  const count = size === BOOK ? TOTAL / BOOK : BOOK / PAGE;
  const selected = Math.floor(page * PAGE / size);
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={[shared.full, shared.center, styles.dim]}>
        <Pressable accessibilityLabel="Close groups" onPress={close} style={StyleSheet.absoluteFill} />
        <View style={styles.picker}>
          <View style={shared.row}>
            <Label style={styles.pickerTitle}>{size === BOOK ? 'Choose a set' : 'Choose a group'}</Label>
            <IconButton icon="close" label="Close" onPress={close} />
          </View>
          <ScrollView contentOffset={{y: Math.max(0, selected - start - 2) * 48, x: 0}}>
            {Array.from({length: count}, (_, n) => {
              const id = n + start;
              return (
                <Tap key={id} style={[shared.row, styles.option, id === selected && styles.chosen]}
                  onPress={() => pick(id * size / PAGE)}>
                  <Label>{range(id, size)}</Label>
                  {id === selected && <Icon name="tick" size={20} />}
                </Tap>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const star = 'M12 2L15.3 8.4L22.5 9.5L17.3 14.7L18.5 22L12 18.5L5.5 22L6.7 14.7L1.5 9.5L8.7 8.4Z';
function Rating({stars, current, width}: {stars: number; current: boolean; width: number}) {
  return (
    <Svg width={width} height={width * .32} viewBox="0 0 76 24">
      <Defs><Gradient id="gold" x2="0" y2="1">
        <Stop offset="0" stopColor="#ffff9a"/><Stop offset=".55" stopColor="#ffdf00"/><Stop offset="1" stopColor="#ffad06"/>
      </Gradient></Defs>
      {[0, 1, 2].map(n => <Path key={n} transform={'translate(' + 26 * n + ' 0)'} d={star}
        fill={n < stars ? 'url(#gold)' : 'none'} strokeLinejoin="round" strokeWidth="1.8"
        stroke={n < stars ? '#ff9500' : current ? '#fff' : '#70abe5'}/>)}
    </Svg>
  );
}

const Tile = React.memo(function Tile({id, current, stars, locked, width, height, select}: {
  id: number; current: boolean; stars: number; locked: boolean; width: number; height: number;
  select: (id: number) => void;
}) {
  const title = 'Level ' + id + ', ' + (locked ? 'locked' : current ? 'current' : stars + ' of 3 stars');
  const fontSize = Math.min(height * .52, width * (id > 999 ? .29 : id > 99 ? .37 : .46));
  return (
    <Tap style={[sky.raised, styles.cell, {width, height}, locked && styles.locked, current && styles.current]}
      accessibilityLabel={title} accessibilityState={{selected: current, disabled: locked}}
      onPress={() => select(id)}>
      {current && <LinearGradient style={StyleSheet.absoluteFill} colors={gloss}/>}
      <Label style={[sky.heavy, {fontSize}, locked && styles.dimNumber, current && styles.white]}
        maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit>{id}</Label>
      <Rating stars={stars} current={current} width={Math.min(width * .72, height * .78)}/>
      {locked && <View style={styles.corner}><Icon name="lock" color="#386598" size={15}/></View>}
      {current && <View style={[styles.corner, styles.now]}><Icon name="play" color={blue} size={12}/></View>}
    </Tap>
  );
});

export function Levels({game}: {game: Session}) {
  const current = game.current;
  const initial = game.fromHome || game.panel === 'levels' && !game.left ? current : game.id;
  const [page, setPage] = useState(Math.floor((initial - 1) / PAGE));
  const [size, setSize] = useState(0);
  const [number, setNumber] = useState('');
  const [warning, setWarning] = useState('');
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const w = Math.min(windowWidth, 510);
  const compact = windowHeight < 665;
  const width = Math.floor((w - 54) / 3);
  const height = Math.min(width * .93, Math.max(78, (windowHeight - (compact ? 313 : 377)) / 3));
  const first = page * PAGE + 1;
  const book = Math.floor((first - 1) / BOOK);
  const scroll = useRef<ScrollView>(null);
  const done = game.records.size === TOTAL;

  function change(next: number) {
    Keyboard.dismiss();
    setSize(0);
    setWarning('');
    setPage(next);
    scroll.current?.scrollTo({y: 0, animated: false});
  }

  const select = React.useCallback((id: number) => {
    Keyboard.dismiss();
    if (!game.canEnter(id)) {
      setWarning('Level ' + id + ' is locked. Complete Level ' + current + ' first.');
      return;
    }
    void game.enter(id);
  }, [game, current]);

  function jump() {
    const id = Number(number);
    if (!Number.isInteger(id) || id < 1 || id > TOTAL) {
      setWarning('Choose a level from 1 to 4000.');
      return;
    }
    select(id);
  }

  return (
    <View style={shared.full}>
      <Sky/>
      <View style={[shared.full, sky.bounds]}>
        <SkyHeader title="Levels" back={game.close} right={
          <View style={styles.bird}><Sprite kind="flying" width={78}/></View>
        }/>
        <View style={[shared.line, sky.raised, styles.input]}>
          <Icon name="search" size={20} color="#5383b9"/>
          <TextInput style={styles.search} keyboardType="number-pad" returnKeyType="go"
            maxLength={4} value={number} onSubmitEditing={jump} onChangeText={t => {
              setNumber(t.replace(/[^0-9]/g, ''));
              setWarning('');
            }}
            placeholder="Jump to level" placeholderTextColor="#6584a5"
            maxFontSizeMultiplier={1.15} accessibilityLabel="Level number"/>
          <IconButton icon="go" label="Go to level" style={styles.go} color="#fff" onPress={jump}/>
        </View>
        <View style={shared.row}>
          <Tap style={[shared.line, styles.pack]} onPress={() => { Keyboard.dismiss(); setSize(BOOK); }}>
            <Label maxFontSizeMultiplier={1.1} style={[sky.heavy, styles.packLabel]}>{range(book, BOOK)}</Label>
            <Icon name="down" size={17}/>
          </Tap>
          <View style={shared.line}>
            <Icon name="done" size={17} color="#10af55"/>
            <Label style={styles.count}>{game.records.size} / {TOTAL}</Label>
          </View>
        </View>
        <ScrollView ref={scroll} style={shared.full} contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled"
          onLayout={e => {
            if (initial < first || initial >= first + PAGE) return;
            const row = Math.floor((initial - first) / 3);
            const y = row * (height + 10) - e.nativeEvent.layout.height * .35;
            if (y > 0) scroll.current?.scrollTo({y, animated: false});
          }}>
          {Array.from({length: PAGE}, (_, i) => {
            const id = first + i;
            return <Tile key={id} id={id} current={id === current && !done} stars={game.starsFor(id)}
              locked={!game.canEnter(id)} width={width} height={height} select={select}/>;
          })}
        </ScrollView>
        <View style={[styles.footer, compact && styles.tight]}>
          <View style={[shared.line, styles.hint]}>
            {!done && <Icon name="lock" color="#144784" size={15}/>}
            <Label numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} accessibilityLiveRegion="polite"
              style={[styles.unlock, !!warning && styles.error]}>
              {warning || (done ? 'All 4,000 levels complete!' : current === TOTAL ? 'Final level unlocked!' :
                'Complete Level ' + current + ' to unlock Level ' + (current + 1))}
            </Label>
          </View>
          <Primary icon="play" title={(done ? 'Replay Level ' : 'Play Level ') + current} small onPress={() => select(current)}/>
          <View style={[shared.row, sky.raised, styles.pager]}>
            <IconButton icon="back" label="Previous group" disabled={!page}
              size={20} onPress={() => change(page - 1)}/>
            <Tap style={[shared.line, styles.pack]} onPress={() => { Keyboard.dismiss(); setSize(PAGE); }}>
              <Label style={[sky.heavy, styles.range]}>{range(page, PAGE)}</Label>
              <Icon name="down" size={16}/>
            </Tap>
            <IconButton icon="chev" label="Next group" size={20}
              disabled={first + PAGE > TOTAL} onPress={() => change(page + 1)}/>
          </View>
        </View>
      </View>
      {size > 0 && <GroupPicker size={size} page={page} pick={change} close={() => setSize(0)}/>}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {paddingLeft: 16, height: 47, paddingRight: 4, borderRadius: 24, borderBottomWidth: 2},
  error: {color: '#a11948'},
  search: {flex: 1, height: 44, padding: 0, color: '#061535', fontFamily: 'AtlasBold', fontSize: 17},
  go: {width: 46, height: 36, backgroundColor: blue, borderRadius: 19},
  bird: {marginRight: 24},
  pack: {minHeight: 43, gap: 3},
  packLabel: {fontSize: 15, letterSpacing: -.4},
  count: {fontSize: 14, color: '#315379'},
  grid: {paddingVertical: 7, gap: 10, flexDirection: 'row', flexWrap: 'wrap'},
  cell: {borderRadius: 17, overflow: 'hidden', paddingBottom: 3, paddingTop: 4, gap: 4},
  locked: {backgroundColor: '#deefff', borderColor: '#c4e3fa'},
  current: {backgroundColor: blue, borderColor: '#ffca00', borderWidth: 3, borderBottomWidth: 4},
  white: {color: 'white'},
  dimNumber: {color: '#44668e'},
  corner: {position: 'absolute', top: 4, right: 5},
  now: {width: 17, height: 17, borderRadius: 9, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center'},
  hint: {justifyContent: 'center', minHeight: 25},
  unlock: {flexShrink: 1, fontSize: 14, color: '#063667'},
  footer: {gap: 9, paddingTop: 6, paddingBottom: 12},
  tight: {gap: 4, paddingBottom: 6},
  pager: {borderRadius: 25},
  range: {fontSize: 15},
  dim: {backgroundColor: '#06173566', padding: 24},
  picker: {backgroundColor: '#fff', borderRadius: 22, padding: 18, maxHeight: '80%', width: '100%', maxWidth: 385},
  pickerTitle: {fontSize: 20, letterSpacing: -.5},
  option: {height: 48, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'space-between'},
  chosen: {backgroundColor: '#e7f3ff'},
});
