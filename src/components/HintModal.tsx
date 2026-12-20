import React from 'react';
import {StyleSheet, Text} from 'react-native';
import {type as typography} from '../theme/menuTypography';
import {Button} from './Button';
import {MenuHero} from './MenuArt';
import {MenuModal} from './MenuModal';
interface Props {
  visible: boolean;
  rewarded: boolean;
  loading: boolean;
  cooldown: number;
  error: string | null;
  remaining: number;
  onConfirm: () => void;
  onCancel: () => void;
}
export function HintModal({
  visible,
  remaining, rewarded, loading, error, cooldown,
  onConfirm,
  onCancel,
}: Props): React.JSX.Element | null {
  if (!visible) {
    return null;
  }
  return (
    <MenuModal>
      <MenuHero kind="bulb" size={138} />
      <Text accessibilityRole="header" style={styles.title}>
        Need a little help?
      </Text>
      <Text style={styles.body}>
        {rewarded
          ? 'Watch a video for one more hint, or keep playing for free.'
          : 'Reveal a clear exit. A hint limits this run to two stars.'}
      </Text>
      {error && <Text accessibilityRole="alert" style={styles.body}>{error}</Text>}
      <Button
        label={loading ? 'Loading ad…' : rewarded ? 'Watch ad for a hint' :
          cooldown > 0 ? 'Ready in ' + cooldown + 's' : `Use hint · ${remaining} left`}
        variant="hint"
        disabled={loading || (!rewarded && (remaining === 0 || cooldown > 0))}
        onPress={onConfirm}
        style={styles.button}
      />
      <Button
        label="Keep playing"
        disabled={loading}
        variant="neutral"
        glow={false}
        onPress={onCancel}
        style={styles.button}
      />
    </MenuModal>
  );
}
const styles = StyleSheet.create({
  title: {...typography.display(27), textAlign: 'center'},
  body: {
    ...typography.body(16),
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 22,
  },
  button: {alignSelf: 'stretch'},
});
