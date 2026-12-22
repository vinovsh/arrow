import React from 'react';
import {
  Pressable, requireNativeComponent, StyleSheet, Text, View,
} from 'react-native';
import type {PressableProps, StyleProp, TextProps, ViewProps, ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {layout} from './catalog';
import {Icon} from './Icon';
import type {IconName} from './Icon';
import type {Session} from './Session';
import {obstacle} from './engine';

export const Surface = requireNativeComponent<ViewProps & {scene: string}>('ArrowSurface');

export function scene(game: Session, night: boolean) {
  const [w, h, , , code] = game.board.grid;
  const {gone, bad} = game.run;
  const cue = game.reactions.cue;
  const focus = game.inspect >= 0 ? game.inspect : game.run.focus >= 0 ? game.run.focus : game.tutorialFocus;
  const distance = focus < 0 ? 0 : obstacle(game.board.paths[focus], new Set(gone));
  return JSON.stringify({
    w, h, code, night, gone, bad, focus, distance, session: game.serial,
    bump: game.bump, stop: game.stop, motion: game.motion,
    viewport: game.viewport, zoomed: game.zoomed, intro: game.intro,
    spark: cue?.key, power: cue?.intensity, arrow: cue?.arrow, celebrating: game.celebrating,
  });
}

export const Miniature = React.memo(function Miniature({id}: {id: number}) {
  const [w, h, , , code] = layout(id);
  const data = JSON.stringify({w, h, code, session: -id - 10, mini: true});
  return (
    <View style={shared.full} importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Surface style={shared.full} scene={data} />
    </View>
  );
});

export function Label({style, regular, ...props}: TextProps & {regular?: boolean}) {
  return <Text maxFontSizeMultiplier={1.25} style={[shared.bold, regular && shared.normal, style]} {...props} />;
}

interface TapProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
}
export function Tap({style, children, ...props}: TapProps) {
  return (
    <Pressable accessibilityRole="button" {...props}
      style={({pressed}) => [shared.center, style, pressed && shared.down, props.disabled && shared.off]}>
      {children}
    </Pressable>
  );
}

export function IconButton({icon, label, size, color, ...props}: TapProps & {
  icon: IconName; label: string; size?: number; color?: string;
}) {
  return (
    <Tap accessibilityLabel={label} {...props} style={[shared.icon, props.style]}>
      <Icon name={icon} size={size} color={color} />
    </Tap>
  );
}

export function Action({title, onPress, quiet = false, icon, disabled = false}: {
  title: string; onPress: () => void; quiet?: boolean; icon?: IconName; disabled?: boolean;
}) {
  return (
    <Tap accessibilityLabel={title} onPress={onPress} disabled={disabled}
      style={[shared.action, quiet && shared.link]}>
      {!quiet && (
        <LinearGradient colors={['#209aff', '#1172f6']} start={{x: 0, y: 0}} end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill} />
      )}
      {icon && <Icon name={icon} size={20} color={quiet ? '#2377d8' : '#fff'} />}
      <Label style={quiet ? shared.linkText : shared.white}>{title}</Label>
    </Tap>
  );
}

export const shared = StyleSheet.create({
  full: {flex: 1},
  center: {alignItems: 'center', justifyContent: 'center'},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  line: {flexDirection: 'row', alignItems: 'center', gap: 6},
  bold: {fontFamily: 'AtlasBold', color: '#061535', fontSize: 16, includeFontPadding: false},
  normal: {fontFamily: 'AtlasRegular'},
  icon: {width: 44, height: 44, borderRadius: 22},
  down: {transform: [{scale: .95}], opacity: .8},
  off: {opacity: .29},
  action: {width: '100%', height: 49, flexDirection: 'row', borderRadius: 25, overflow: 'hidden', gap: 8, marginTop: 8},
  link: {height: 41, marginTop: 4},
  linkText: {color: '#2377d8'},
  white: {color: '#fff'},
});
