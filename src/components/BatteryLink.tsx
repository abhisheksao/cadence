import { useSyncExternalStore } from 'react';
import { AppState, Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { backgroundHost } from '@/platform/background';

/** The setting changes outside the app, so read it again each time the user comes back. */
function subscribeToReturn(onChange: () => void) {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}

/**
 * Offers the battery exemption again, for users who declined it at first (FR-017). Renders
 * nothing once the app has it (TN7), and on platforms without one (iOS).
 */
export function BatteryLink() {
  const exempt = useSyncExternalStore(subscribeToReturn, () => backgroundHost.isBatteryExempt());
  if (!backgroundHost.canRequestBatteryExemption || exempt) return null;
  const label = 'App stopping mid-session? Allow it to run in the background';
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => {
        void backgroundHost.requestBatteryExemption();
      }}
      hitSlop={8}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { color: '#FF7A45', fontSize: 15, textAlign: 'center', textDecorationLine: 'underline' },
});
