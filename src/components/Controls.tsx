import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { Status } from '@/engine/types';

export type SessionControls = {
  pause(): void;
  resume(): void;
  skip(): void;
  back(): void;
  stop(): void;
};

type ButtonProps = { label: string; text: string; onPress: () => void; primary?: boolean };

function ControlButton({ label, text, onPress, primary }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.button, primary && styles.primary, { opacity: pressed ? 0.75 : 1 }]}
    >
      <Text style={[styles.text, primary && styles.primaryText]}>{text}</Text>
    </Pressable>
  );
}

/** Pause/resume, optional back/skip, optional done, optional mute/unmute, and stop (User Story 2, R12, TU8). */
export function Controls({
  status,
  controls,
  onDone,
  skipBack = true,
  muted = false,
  onMute,
}: {
  status: Status;
  controls: SessionControls;
  onDone?: () => void;
  skipBack?: boolean;
  muted?: boolean;
  onMute?: (muted: boolean) => void;
}) {
  if (status !== 'running' && status !== 'paused') return null;
  const muteLabel = muted ? 'Unmute' : 'Mute';
  return (
    <View style={styles.row}>
      {skipBack ? <ControlButton label="Back" text="⏮" onPress={() => controls.back()} /> : null}
      {status === 'running' ? (
        <ControlButton label="Pause" text="Pause" onPress={() => controls.pause()} primary />
      ) : (
        <ControlButton label="Resume" text="Resume" onPress={() => controls.resume()} primary />
      )}
      {skipBack ? <ControlButton label="Skip to next phase" text="⏭" onPress={() => controls.skip()} /> : null}
      {onDone ? <ControlButton label="Done" text="Done" onPress={onDone} /> : null}
      {onMute ? <ControlButton label={muteLabel} text={muteLabel} onPress={() => onMute(!muted)} /> : null}
      <ControlButton label="Stop" text="Stop" onPress={() => controls.stop()} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' },
  button: {
    minWidth: 64,
    minHeight: 56,
    borderRadius: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2A313C',
  },
  primary: { backgroundColor: '#FF7A45', minWidth: 120 },
  text: { color: '#E6EDF3', fontSize: 20, fontWeight: '700' },
  primaryText: { color: '#0E1116' },
});
