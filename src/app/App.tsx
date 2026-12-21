import React, {useEffect, useState, useSyncExternalStore} from 'react';
import {BackHandler, StatusBar, StyleSheet, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {Icon} from '../atlas/Icon';
import {Session} from '../atlas/Session';
import {Play} from '../atlas/Play';
import {Panel, Victory} from '../atlas/Panels';
import {Levels} from '../atlas/Levels';
import {SaveStore} from '../storage/SaveStore';
import {LeaderboardOverlay} from '../components/LeaderboardOverlay';
import {climbFor} from '../game/leaderboard/board';

function Campaign() {
  const [game] = useState(() => new Session());
  useSyncExternalStore(game.subscribe, game.snapshot);
  useEffect(() => {
    const dispose = game.connect();
    const sub = BackHandler.addEventListener('hardwareBackPress', game.close);
    void game.load();
    return () => {
      sub.remove();
      dispose();
    };
  }, [game]);
  const rank = game.panel === 'rank';
  const levels = game.panel === 'levels';
  const won = game.panel === 'won';
  const play = game.panel === 'play';
  const dark = SaveStore.data.nightBoard && !rank && !levels;
  const backgroundColor = won ? '#1375ee' : dark ? '#10213b' : levels ? '#f3f7fc' : '#fdfdfe';
  return (
    <SafeAreaView style={[styles.root, {backgroundColor}]}>
      <StatusBar translucent={false} backgroundColor={backgroundColor}
        barStyle={won || dark ? 'light-content' : 'dark-content'} />
      {!game.ready ? (
        <View style={styles.loading}><Icon name="logo" size={64} /></View>
      ) : levels ? (
        <Levels game={game} />
      ) : rank ? (
        <LeaderboardOverlay visible climb={climbFor(game.score, game.score, Date.now())}
          primaryLabel="Back to settings" onNext={game.close} />
      ) : won ? (
        <Victory game={game} />
      ) : (
        <>
          <View style={styles.root} pointerEvents={play ? 'auto' : 'none'}
            importantForAccessibility={play ? 'auto' : 'no-hide-descendants'}>
            <Play game={game} />
          </View>
          {!play && <Panel game={game} />}
        </>
      )}
    </SafeAreaView>
  );
}

export default function App(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <Campaign />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  loading: {flex: 1, justifyContent: 'center', alignItems: 'center'},
});
