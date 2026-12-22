import React, {useEffect, useMemo, useRef} from 'react';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Label, shared, Tap} from '../atlas/Controls';
import {Icon} from '../atlas/Icon';
import {blue, Portrait, Primary, Sky, sky, SkyHeader} from '../atlas/Sky';
import {avatars} from '../atlas/profile';
import type {Profile} from '../atlas/profile';
import {hashSeed} from '../utils/rng';
import type {Climb} from '../game/leaderboard/board';

interface Props {
  visible: boolean;
  climb: Climb;
  onNext: () => void;
  onHome?: () => void;
  primaryLabel?: string;
  profile?: Profile;
  onEdit?: () => void;
}

/** Reuse the existing offline league and five-row window, with one identity for both player slots. */
export function LeaderboardOverlay({
  visible, climb, onNext, onHome, primaryLabel = 'Next Level', profile, onEdit,
}: Props): React.JSX.Element | null {
  const insets = useSafeAreaInsets();
  const actionTaken = useRef(false);
  useEffect(() => { actionTaken.current = false; }, [visible, climb]);
  const rows = useMemo(() => {
    const first = Math.max(0, Math.min(climb.after.playerRank - 3, climb.after.rows.length - 5));
    return climb.after.rows.slice(first, first + 5);
  }, [climb]);
  if (!visible) return null;
  const player = climb.after.rows.find(row => row.isPlayer);
  const name = profile?.name ?? 'You';
  const avatar = profile?.avatar ?? 'Bird';
  const invoke = (action: () => void) => {
    if (actionTaken.current) return;
    actionTaken.current = true;
    action();
  };
  return (
    <View style={[s.root, !profile && {paddingTop: insets.top, paddingBottom: insets.bottom}]}>
      <Sky/>
      <View style={[sky.bounds, shared.full]}>
        <SkyHeader title="Leaderboard" back={() => invoke(onHome ?? onNext)}
          right={<Icon name="trophy" size={36}/>}/>
        <ScrollView style={shared.full} showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
          <Label style={s.league}>{climb.after.leagueName} league  ·  Offline</Label>
          <View style={[sky.raised, s.summary]}>
            <Tap onPress={onEdit} accessibilityLabel={'Edit profile, ' + name + ', ' + avatar}
              style={[shared.line, s.identity]}>
              <Portrait avatar={avatar} size={60}/>
              <Label style={[sky.heavy, s.name]} numberOfLines={1} adjustsFontSizeToFit>{name}</Label>
              {onEdit && <Icon name="edit" size={18}/>}
            </Tap>
            <View style={[shared.row, s.stats]}>
              <View style={s.stat}><Label style={s.small}>Your rank</Label>
                <Label style={[sky.heavy, s.value]}>#{climb.after.playerRank}</Label></View>
              <View style={s.stat}><Label style={s.small}>Your points</Label>
                <Label style={[sky.heavy, s.value]}>{(player?.score ?? 0).toLocaleString()}</Label></View>
            </View>
          </View>
          {climb.gained > 0 && <Label style={s.league}>
            +{climb.gained.toLocaleString()} points{climb.placesGained ? '  ·  Up ' + climb.placesGained : ''}
          </Label>}
          {rows.map(row => {
            const display = row.isPlayer ? name : row.name;
            const face = row.isPlayer ? avatar : avatars[Math.abs(hashSeed(row.id)) % avatars.length];
            return (
              <View key={row.id} accessible
                accessibilityLabel={'Rank '+row.rank+', '+display+', '+row.score+' points, '+face}
                style={[shared.line, sky.raised, s.row, row.isPlayer && s.player]}>
                <Label style={[sky.heavy, s.rank]}>{row.rank}</Label>
                <Portrait avatar={face} size={38}/>
                <Label style={[sky.heavy, s.handle, row.isPlayer && s.active]} numberOfLines={1}>{display}</Label>
                <Label style={s.points}>{row.score.toLocaleString()}</Label>
              </View>
            );
          })}
        </ScrollView>
        <View style={s.footer} testID="leaderboard-actions">
          <Primary title={primaryLabel} icon={profile ? 'back' : 'chev'} small onPress={() => invoke(onNext)}/>
          {onHome && <Tap onPress={() => invoke(onHome)} accessibilityLabel="Home" style={s.home}><Label>Home</Label></Tap>}
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  root: {...StyleSheet.absoluteFillObject, zIndex: 45, backgroundColor: '#eeffff'},
  content: {gap: 9, paddingBottom: 14, paddingHorizontal: 3},
  league: {fontSize: 16, textAlign: 'center', color: '#00256c', paddingVertical: 6},
  summary: {paddingHorizontal: 14, paddingVertical: 12, gap: 10, marginBottom: 6},
  identity: {gap: 12},
  name: {fontSize: 23, flexShrink: 1},
  stats: {backgroundColor: '#e9f6ff', paddingVertical: 7, borderRadius: 16},
  stat: {flex: 1, alignItems: 'center'},
  small: {color: '#345987', fontSize: 13},
  value: {fontSize: 20},
  row: {minHeight: 59, paddingHorizontal: 12, borderRadius: 18, gap: 9},
  player: {backgroundColor: '#fff8d6', borderColor: '#ffbd11', borderWidth: 2},
  rank: {width: 25, textAlign: 'center', fontSize: 16},
  handle: {flex: 1, fontSize: 16},
  active: {color: blue},
  points: {fontSize: 14},
  footer: {paddingTop: 8, paddingBottom: 15},
  home: {minHeight: 44},
});
