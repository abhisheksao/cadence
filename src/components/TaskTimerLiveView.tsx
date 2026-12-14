import { StyleSheet, View, useColorScheme } from 'react-native';

import { Text } from '@/components/Text';
import { formatClock } from '@/format/clock';
import type { SessionState } from '@/session/controller';

/** Live task timer view: chunk countdown (task remaining), chunk & next reminder, overtime count-up, paused, elapsed (TU6, TU7). */
export function TaskTimerLiveView({ state }: { state: SessionState }) {
  const dark = useColorScheme() === 'dark';
  const color = dark ? '#E6EDF3' : '#0E1116';
  const { phase, index, definition, phaseElapsedMs, phaseRemainingMs, totalElapsedMs, status } = state;

  const isOvertime = phase?.kind === 'overtime';
  const elapsedSec = Math.floor(totalElapsedMs / 1_000);
  const totalTaskMs = definition.phases.reduce(
    (sum, p) => sum + (p.kind === 'chunk' ? (p.durationSec ?? 0) * 1_000 : 0),
    0,
  );
  const taskLeftSec = Math.max(0, Math.ceil((totalTaskMs - totalElapsedMs) / 1_000));
  const nextRemSec = Math.max(0, Math.ceil((phaseRemainingMs ?? 0) / 1_000));
  const overSec = Math.floor(phaseElapsedMs / 1_000);
  const nextPhase = definition.phases[index + 1];

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color }]} accessibilityRole="header">
        {state.title}
      </Text>
      {isOvertime ? (
        <>
          <Text style={styles.overtimeLabel}>Overtime</Text>
          <Text style={[styles.clock, styles.overtimeClock]}>{formatClock(overSec)}</Text>
        </>
      ) : (
        <>
          {phase?.subtitle ? <Text style={[styles.subtitle, { color }]}>{phase.subtitle}</Text> : null}
          <Text style={[styles.clock, { color }]}>{formatClock(taskLeftSec)}</Text>
          {nextPhase?.kind === 'chunk' ? (
            <Text style={[styles.next, { color }]}>{`Next reminder in ${formatClock(nextRemSec)}`}</Text>
          ) : null}
        </>
      )}
      {status === 'paused' ? <Text style={styles.badge}>Paused</Text> : null}
      {definition.muted === true ? <Text style={styles.badge}>Muted</Text> : null}
      <Text style={[styles.elapsed, { color }]}>{`Elapsed ${formatClock(elapsedSec)}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 8 },
  title: { fontSize: 36, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 20, opacity: 0.7, textAlign: 'center' },
  overtimeLabel: { color: '#FF7A45', fontSize: 20, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  clock: { fontSize: 72, fontWeight: '300', fontVariant: ['tabular-nums'] },
  overtimeClock: { color: '#FF7A45' },
  next: { fontSize: 16, opacity: 0.8, fontVariant: ['tabular-nums'] },
  badge: { color: '#FF7A45', fontSize: 18, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  elapsed: { fontSize: 18, opacity: 0.7, fontVariant: ['tabular-nums'] },
});
