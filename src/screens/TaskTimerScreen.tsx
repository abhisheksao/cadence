import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useColorScheme } from 'react-native';

import { Controls } from '@/components/Controls';
import { TaskTimerLiveView } from '@/components/TaskTimerLiveView';
import { Text, TextInput } from '@/components/Text';
import { formatClock } from '@/format/clock';
import { TASK_TIMER_MODE_ID, taskTimerDefinition } from '@/modes/taskTimer';
import type { SessionState } from '@/session/controller';
import { useKeepScreenOn } from '@/session/useKeepScreenOn';
import { useSession } from '@/session/useSession';
import { LIMITS, setName } from '@/taskTimer/settings';
import { useTaskTimer } from '@/taskTimer/useTaskTimer';

/**
 * Runs the task timer mode. Shows live controls while a task-timer session is running or paused,
 * an ended summary with "Start again" after completion/stop, and otherwise the task settings.
 * Sessions of other modes never take over this screen (TU10).
 */
export default function TaskTimerScreen() {
  const { state, controller } = useSession();
  const { settings, store } = useTaskTimer();
  const dark = useColorScheme() === 'dark';
  const color = dark ? '#E6EDF3' : '#0E1116';
  const inputBg = dark ? '#1A1F27' : '#F2F4F7';
  const border = dark ? '#2A313C' : '#D0D7DE';

  const session = state?.definition.modeId === TASK_TIMER_MODE_ID ? state : null;
  const isLive = Boolean(session && (session.status === 'running' || session.status === 'paused'));
  useKeepScreenOn(isLive ? session?.definition : undefined, isLive ? session?.status : undefined);

  const [dismissedSession, setDismissedSession] = useState<SessionState | null>(null);

  if (isLive && session) {
    return (
      <ScrollView contentContainerStyle={styles.live}>
        <TaskTimerLiveView state={session} />
        <Controls
          status={session.status}
          controls={controller}
          skipBack={false}
          onDone={() => controller.complete()}
        />
      </ScrollView>
    );
  }

  const ended = session && (session.status === 'done' || session.status === 'stopped');
  if (ended && session !== dismissedSession) {
    const isOvertime = session.phase?.kind === 'overtime';
    return (
      <View style={styles.endedContainer}>
        <View style={styles.ended}>
          <Text style={[styles.endedTitle, { color }]} accessibilityRole="header">
            {session.status === 'done' ? 'Done' : 'Stopped'}
          </Text>
          <Text style={[styles.endedElapsed, { color }]}>
            {formatClock(Math.floor(session.totalElapsedMs / 1_000))}
          </Text>
          {isOvertime ? (
            <Text style={styles.endedOver}>
              {`${formatClock(Math.floor(session.phaseElapsedMs / 1_000))} over`}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start again"
          onPress={() => setDismissedSession(session)}
          style={({ pressed }) => [styles.start, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Text style={styles.startText}>Start again</Text>
        </Pressable>
      </View>
    );
  }

  const start = () => {
    setDismissedSession(null);
    controller.start(taskTimerDefinition(settings)).catch((e: unknown) => {
      console.warn('Could not start the task', e);
    });
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.settings} contentContainerStyle={styles.settingsContent}>
        <View style={styles.field}>
          <Text style={[styles.label, { color }]}>Task name</Text>
          <TextInput
            accessibilityLabel="Task name"
            value={settings.name}
            onChangeText={(text) => store.update((v) => ({ ...v, settings: setName(v.settings, text) }))}
            maxLength={LIMITS.nameMaxLength}
            style={[styles.input, { color, backgroundColor: inputBg, borderColor: border }]}
          />
        </View>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Start"
        onPress={start}
        style={({ pressed }) => [styles.start, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={styles.startText}>Start</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  live: { padding: 24, gap: 32, alignItems: 'center' },
  settings: { flex: 1 },
  settingsContent: { gap: 16 },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
  },
  endedContainer: { flex: 1, padding: 24, justifyContent: 'space-between' },
  ended: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  endedTitle: { fontSize: 28, fontWeight: '700' },
  endedElapsed: { fontSize: 44, fontWeight: '300', fontVariant: ['tabular-nums'] },
  endedOver: { color: '#FF7A45', fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  start: { backgroundColor: '#FF7A45', borderRadius: 14, paddingVertical: 18, alignItems: 'center' },
  startText: { color: '#0E1116', fontSize: 20, fontWeight: '700' },
});
