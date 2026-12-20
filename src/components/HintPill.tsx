import React, {useEffect} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {ClickPressable} from './ClickPressable';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {menuTheme as theme} from '../theme/menuTheme';
import {type as typography} from '../theme/menuTypography';
import {Haptics} from '../haptics/HapticService';

interface Props {
  remaining: number;
  onPress: () => void;
  disabled?: boolean;
  rewardAvailable?: boolean;
  /** §3.3 / §6 — pulses once when the player is stuck, and on level 7's coach mark. */
  pulsing?: boolean;
}

/** §3.4 — three free hints per level, refilled on entry. The badge is the counter. */
export function HintPill({
  remaining,
  onPress,
  disabled = false,
  rewardAvailable = false,
  pulsing = false,
}: Props): React.JSX.Element {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!pulsing) {
      scale.value = withTiming(1, {duration: 150});
      return;
    }
    scale.value = withRepeat(
      withSequence(
        withTiming(1.08, {duration: 420, easing: Easing.inOut(Easing.sin)}),
        withTiming(1, {duration: 420, easing: Easing.inOut(Easing.sin)}),
      ),
      3,
      false,
    );
  }, [pulsing, scale]);

  const style = useAnimatedStyle(() => ({transform: [{scale: scale.value}]}));

  return (
    <Animated.View style={style}>
      <ClickPressable
        accessibilityRole="button"
        accessibilityLabel={rewardAvailable ? 'Watch an ad for a hint' : `Use hint, ${remaining} left`}
        disabled={disabled || (remaining === 0 && !rewardAvailable)}
        onPress={() => {
          Haptics.selection();
          onPress();
        }}>
        <LinearGradient
          colors={['#FFE577', '#FFC342']}
          start={{x: 0, y: 0}}
          end={{x: 0, y: 1}}
          style={[
            styles.pill,
            (disabled || (remaining === 0 && !rewardAvailable)) && styles.disabled,
          ]}>
          <Text style={styles.icon}>💡</Text>
          <Text style={styles.label}>Hint</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{rewardAvailable ? '+' : remaining}</Text>
          </View>
        </LinearGradient>
      </ClickPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.pastel.yellow,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  disabled: {opacity: 0.4},
  icon: {fontSize: 23},
  label: {...typography.ui(15), color: theme.text.primary},
  badge: {
    position: 'absolute',
    right: -6,
    top: -8,
    borderWidth: 2,
    borderColor: theme.bg.panel,
    minWidth: 28,
    height: 28,
    paddingHorizontal: 5,
    borderRadius: 14,
    backgroundColor: theme.state.badge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {...typography.ui(13), color: theme.bg.panel},
});
