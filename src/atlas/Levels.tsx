import React, {useRef, useState} from 'react';
import {Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View} from 'react-native';
import {BOOK, labels, layout, PAGE, TOTAL} from './catalog';
import {IconButton, Label, Miniature, shared, Tap} from './Controls';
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

const Tile = React.memo(function Tile({id, current, solved, width, game}: {
  id: number; current: boolean; solved: boolean; width: number; game: Session;
}) {
  const [, , tier, , code] = layout(id);
  const title = 'Level ' + id + ', ' + labels[tier] + ', ' + code.split('.').length + ' arrows';
  return (
    <Tap style={[styles.cell, {width}, current && styles.current]}
      accessibilityLabel={title + (solved ? ', completed' : '')}
      accessibilityState={{selected: current}}
      onPress={() => { Keyboard.dismiss(); void game.enter(id); }}>
      <View style={styles.preview}><Miniature id={id} /></View>
      <Label style={[styles.number, current && styles.blue]}>{id}</Label>
      {solved && <View style={[shared.center, styles.check]}><Icon name="tick" color="#fff" size={12} /></View>}
    </Tap>
  );
});

export function Levels({game}: {game: Session}) {
  const [page, setPage] = useState(Math.floor((game.id - 1) / PAGE));
  const [size, setSize] = useState(0);
  const [number, setNumber] = useState('');
  const [invalid, setInvalid] = useState(false);
  const w = Math.min(useWindowDimensions().width, 620);
  const columns = w >= 500 ? 4 : 3;
  const width = Math.floor((w - 40 - 10 * (columns - 1)) / columns);
  const scroll = useRef<ScrollView>(null);
  const first = page * PAGE + 1;
  const book = Math.floor((first - 1) / BOOK);

  function change(next: number) {
    Keyboard.dismiss();
    setSize(0);
    setPage(next);
    scroll.current?.scrollTo({y: 0, animated: false});
  }

  function jump() {
    const id = Number(number);
    if (!Number.isInteger(id) || id < 1 || id > TOTAL) {
      setInvalid(true);
      return;
    }
    Keyboard.dismiss();
    void game.enter(id);
  }

  return (
    <View style={styles.library}>
      <View style={[styles.body, {width: w}]}>
        <View style={styles.head}>
          <View style={shared.row}>
            <View style={shared.line}>
              <Icon name="logo" size={38} />
              <Label style={styles.title}>Arrow Escape</Label>
            </View>
            <IconButton icon="close" label="Close levels" onPress={game.close} />
          </View>
          <View style={[styles.input, invalid && styles.invalid]}>
            <Icon name="search" size={19} color="#8192a7" />
            <TextInput style={styles.search} keyboardType="number-pad" returnKeyType="go"
              maxLength={4} value={number} onSubmitEditing={jump} onChangeText={t => {
                setNumber(t.replace(/[^0-9]/g, ''));
                setInvalid(false);
              }}
              placeholder="Jump to level (1–4000)" placeholderTextColor="#75879f"
              maxFontSizeMultiplier={1.15} accessibilityLabel="Level number" />
            <IconButton icon="go" label="Go to level" style={styles.go} onPress={jump} />
          </View>
          {invalid && <Label style={styles.error}>Choose a level from 1 to 4000.</Label>}
          <View style={shared.row}>
            <Tap style={[shared.line, styles.pack]} onPress={() => { Keyboard.dismiss(); setSize(BOOK); }}>
              <Label maxFontSizeMultiplier={1.1} style={styles.packLabel}>{range(book, BOOK)}</Label>
              <Icon name="down" size={17} />
            </Tap>
            <View style={shared.line}>
              <Icon name="done" size={16} color="#28967e" />
              <Label style={styles.count}>{game.records.size} / {TOTAL}</Label>
            </View>
          </View>
        </View>
        <ScrollView ref={scroll} contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled"
          onLayout={e => {
            if (game.id >= first && game.id < first + PAGE) {
              const row = Math.floor((game.id - first) / columns);
              const y = row * ((width - 16) * .88 + 53) - e.nativeEvent.layout.height * .34;
              if (y > 0) {
                requestAnimationFrame(() => scroll.current?.scrollTo({y, animated: false}));
              }
            }
          }}>
          {Array.from({length: PAGE}, (_, i) => {
            const id = first + i;
            return <Tile key={id} id={id} current={id === game.id} solved={game.records.has(id)} width={width} game={game} />;
          })}
        </ScrollView>
        <View style={[shared.row, styles.pager]}>
          <IconButton icon="back" label="Previous group" style={styles.page} disabled={!page}
            size={20} onPress={() => change(page - 1)} />
          <Tap style={[shared.line, styles.pack]} onPress={() => { Keyboard.dismiss(); setSize(PAGE); }}>
            <Label style={styles.range}>{range(page, PAGE)}</Label>
            <Icon name="down" size={16} />
          </Tap>
          <IconButton icon="chev" label="Next group" size={20} style={styles.page}
            disabled={first + PAGE > TOTAL} onPress={() => change(page + 1)} />
        </View>
      </View>
      {size > 0 && <GroupPicker size={size} page={page} pick={change} close={() => setSize(0)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  library: {flex: 1, backgroundColor: '#f3f7fc', alignItems: 'center'},
  body: {flex: 1},
  head: {paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6},
  title: {letterSpacing: -.95, fontSize: 23, marginLeft: 4},
  input: {
    backgroundColor: '#fff', borderRadius: 14, paddingLeft: 13, borderWidth: 1, borderColor: '#dbe5f2',
    height: 48, marginTop: 16, marginBottom: 7, flexDirection: 'row', alignItems: 'center', gap: 7,
  },
  invalid: {borderColor: '#db4759'},
  error: {fontSize: 13, color: '#b93342'},
  search: {flex: 1, height: 46, padding: 0, color: '#061535', fontFamily: 'AtlasRegular', fontSize: 16},
  go: {width: 37, height: 37, backgroundColor: '#ecf5ff', marginRight: 4, borderRadius: 10},
  pack: {minHeight: 43, gap: 3},
  packLabel: {fontSize: 15, letterSpacing: -.4},
  count: {fontSize: 13, color: '#617793'},
  grid: {paddingHorizontal: 20, paddingTop: 3, paddingBottom: 16, gap: 10, flexDirection: 'row', flexWrap: 'wrap'},
  cell: {
    paddingTop: 10, paddingBottom: 6, paddingHorizontal: 7, gap: 6, borderRadius: 15,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#e0e9f3',
  },
  current: {backgroundColor: '#e9f4ff', borderWidth: 2, borderColor: '#187ffc', paddingHorizontal: 6, paddingVertical: 7},
  preview: {width: '100%', aspectRatio: 1 / .88},
  number: {fontSize: 14, color: '#364660'},
  blue: {color: '#0872ef'},
  check: {position: 'absolute', right: 5, bottom: 7, width: 16, height: 16, borderRadius: 8, backgroundColor: '#22b997'},
  pager: {paddingHorizontal: 15, paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#dee8f4'},
  range: {fontSize: 14, color: '#47607f'},
  page: {borderRadius: 13, backgroundColor: '#fff', borderWidth: 1, borderColor: '#dfeaf6'},
  dim: {backgroundColor: '#06173566', padding: 24},
  picker: {backgroundColor: '#fff', borderRadius: 22, padding: 18, maxHeight: '80%', width: '100%', maxWidth: 385},
  pickerTitle: {fontSize: 20, letterSpacing: -.5},
  option: {height: 48, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'space-between'},
  chosen: {backgroundColor: '#e7f3ff'},
});
