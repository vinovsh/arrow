import React, {useRef, useState} from 'react';
import {Keyboard, ScrollView, StyleSheet, TextInput, useWindowDimensions, View} from 'react-native';
import {IconButton, Label, shared, Tap} from './Controls';
import {Icon} from './Icon';
import {avatars, nameLimit, nickname, playerName} from './profile';
import {blue, Portrait, Primary, Sky, sky, SkyHeader} from './Sky';
import type {Session} from './Session';

export function ProfileEditor({game}: {game: Session}): React.JSX.Element {
  const [avatar, setAvatar] = useState(game.profile.avatar);
  const [name, setName] = useState(game.profile.name);
  const {width, height} = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const editing = useRef(false);
  const w = Math.min(510, width);
  const tile = Math.floor((w - 56) / 4);
  const size = Math.min(w * .49, Math.max(107, height * .29));
  const clean = playerName(name);
  const save = () => {
    if (!clean || game.busy) return;
    Keyboard.dismiss();
    void game.setProfile({name: clean, avatar});
  };
  return (
    <View style={shared.full}>
      <Sky/>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        ref={scroll} onLayout={() => {
          if (editing.current) scroll.current?.scrollToEnd({animated: false});
        }} contentContainerStyle={[sky.bounds, s.page]}>
        <SkyHeader title={game.named ? 'Edit Profile' : 'Create Profile'} back={game.close}/>
        <View style={[sky.raised, s.frame, {borderRadius: size}]} accessible accessibilityLabel={'Selected avatar, ' + avatar}>
          <Portrait avatar={avatar} size={size}/>
        </View>
        <Label style={[sky.heavy, s.caption]}>Choose an avatar</Label>
        <View style={s.grid}>
          {avatars.map(item => (
            <Tap key={item} accessibilityLabel={item + ' avatar'} accessibilityRole="radio"
              accessibilityState={{checked: avatar === item}} disabled={game.busy}
              onPress={() => { Keyboard.dismiss(); setAvatar(item); }}
              style={[s.tile, {width: tile, height: tile, borderRadius: tile}, item === avatar && s.active]}>
              <Portrait avatar={item} size={tile - 9}/>
              {item === avatar && <View style={sky.badge}><Icon name="tick" size={16} color="#fff"/></View>}
            </Tap>
          ))}
        </View>
        <View style={s.form}>
          <Label style={[sky.heavy, s.name]}>Player name</Label>
          <View style={[shared.line, sky.raised, s.field]}>
            <Icon name="edit" size={20} color={blue}/>
            <TextInput style={s.text} returnKeyType="done" onSubmitEditing={save}
              value={name} editable={!game.busy} onChangeText={setName} selectTextOnFocus
              onFocus={() => { editing.current = true; }} onBlur={() => { editing.current = false; }}
              placeholder="Enter your name" placeholderTextColor="#657b98" maxLength={nameLimit}
              maxFontSizeMultiplier={1.15} autoCorrect={false} accessibilityLabel="Player name" />
            <IconButton label="Suggest a name" icon="dice" color={blue} size={26} style={s.dice}
              disabled={game.busy} onPress={() => setName(nickname(clean))}/>
          </View>
          {(!clean || !!game.message) && <Label style={s.notice} accessibilityLiveRegion="polite">
            {game.message || 'Enter a name or tap the dice.'}
          </Label>}
        </View>
        <Primary title="Save Profile" icon="tick" disabled={!clean || game.busy} onPress={save} small/>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  page: {flexGrow: 1, alignItems: 'center', justifyContent: 'space-evenly', paddingBottom: 18, gap: 11},
  frame: {borderColor: '#ffc21a', borderWidth: 3, borderBottomWidth: 4, padding: 4},
  caption: {fontSize: 23, textAlign: 'center'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', width: '100%', justifyContent: 'space-between', rowGap: 9},
  tile: {backgroundColor: '#fff', borderWidth: 2, borderColor: '#fff', elevation: 5, shadowColor: '#006ac3'},
  active: {borderColor: '#0081ff', borderWidth: 3},
  form: {width: '100%', gap: 6},
  name: {fontSize: 18, paddingLeft: 7},
  field: {height: 53, paddingLeft: 17, paddingRight: 5, borderRadius: 26},
  text: {flex: 1, padding: 0, height: 46, fontFamily: 'AtlasBold', color: '#071741', fontSize: 19},
  dice: {backgroundColor: '#d4f1ff', borderRadius: 20, height: 41},
  notice: {color: '#a62742', fontSize: 14, textAlign: 'center'},
});
