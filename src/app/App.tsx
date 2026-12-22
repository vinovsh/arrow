import React, {useCallback, useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {BackHandler, StatusBar, StyleSheet, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {Session} from '../atlas/Session';
import {Home, Splash} from '../atlas/Home';
import {ProfileEditor} from '../atlas/Profile';
import {Play} from '../atlas/Play';
import {Panel, Victory} from '../atlas/Panels';
import {Levels} from '../atlas/Levels';
import {SaveStore} from '../storage/SaveStore';
import {LeaderboardOverlay} from '../components/LeaderboardOverlay';
import {climbFor} from '../game/leaderboard/board';

function League({game}: {game: Session}) {
  const score = game.score;
  const climb = useMemo(() => climbFor(score, score, Date.now()), [score]);
  return (
    <LeaderboardOverlay visible climb={climb} profile={game.profile} onEdit={() => game.open('profile')}
      primaryLabel="Back" onNext={game.close}/>
  );
}

function Campaign() {
  const [game] = useState(() => new Session());
  const [launched, setLaunched] = useState(false);
  const finish = useCallback(() => setLaunched(true), []);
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
  const screen = game.panel;
  const home = screen === 'home' || (screen === 'options' && game.fromHome);
  const exposed = screen === 'play' || screen === 'home';
  const dark = SaveStore.data.nightBoard && !game.fromHome &&
    !['rank', 'profile', 'levels', 'won'].includes(screen);
  const backgroundColor = !launched ? '#058afa' : dark ? '#10213b' : home ? '#bdecff' : '#0499fa';
  return (
    <SafeAreaView style={[styles.root, {backgroundColor}]}>
      <StatusBar translucent={false} backgroundColor={backgroundColor}
        barStyle={launched && home ? 'dark-content' : 'light-content'} />
      {!launched || !game.ready ? <Splash game={game} finish={finish}/>
        : screen === 'levels' ? <Levels game={game}/>
        : screen === 'profile' ? <ProfileEditor game={game}/>
        : screen === 'rank' ? <League game={game}/>
        : screen === 'won' ? <Victory game={game}/> : (
          <>
            <View style={styles.root} pointerEvents={exposed ? 'auto' : 'none'}
              importantForAccessibility={exposed ? 'auto' : 'no-hide-descendants'}>
              {home ? <Home game={game}/> : <Play game={game}/>}
            </View>
            {!exposed && <Panel game={game}/>}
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
const styles = StyleSheet.create({root: {flex: 1}});
