import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View, useColorScheme } from 'react-native';

import { Controls } from '@/components/Controls';
import { Stepper } from '@/components/Stepper';
import { TaskTimerLiveView } from '@/components/TaskTimerLiveView';
import { Text, TextInput } from '@/components/Text';
import { formatClock } from '@/format/clock';
import { TASK_TIMER_MODE_ID, taskTimerDefinition } from '@/modes/taskTimer';
import type { SessionState } from '@/session/controller';
import { useKeepScreenOn } from '@/session/useKeepScreenOn';
import { useSession } from '@/session/useSession';
import {
  LIMITS,
  QUICK_INTERVALS,
  addChunk,
  adjust,
  adjustChunk,
  canAddChunk,
  canAdjust,
  canAdjustChunk,
  canRemoveChunk,
  chunkSummary,
  formatCompactDuration,
  quickState,
  removeChunk,
  setInterval,
  setName,
  setSplit,
  setVibrateOnly,
  taskTotalSec,
} from '@/taskTimer/settings';
import type { RecentTask } from '@/taskTimer/types';
import { useTaskTimer } from '@/taskTimer/useTaskTimer';

/** Custom recent rows list the lengths up to this many chunks, then only the count (FR-008). */
const MAX_LISTED_CHUNKS = 5;

function splitText(entry: RecentTask): string {
  if (entry.split === 'every') return `every ${formatCompactDuration(entry.intervalSec)}`;
  if (entry.split === 'equal') return `${entry.chunkCount} parts`;
  const chunks = entry.customChunksSec ?? [];
  return chunks.length <= MAX_LISTED_CHUNKS
    ? `${chunks.map((sec) => sec / 60).join(' + ')} min`
    : `${chunks.length} custom chunks`;
}

function formatRecentRow(entry: RecentTask): string {
  const total = formatCompactDuration(taskTotalSec(entry));
  return `${entry.name} · ${total} · ${splitText(entry)}${entry.vibrateOnly ? ' · vibrate' : ''}`;
}

/**
 * Runs the task timer mode. Shows live controls while a task-timer session is running or paused,
 * an ended summary with "Start again" after completion/stop, and otherwise the task settings.
 * Sessions of other modes never take over this screen (TU10).
 */
export default function TaskTimerScreen() {
  const { state, controller } = useSession();
  const { settings, recent, store } = useTaskTimer();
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
          muted={Boolean(session.definition.muted)}
          onMute={(m) => controller.setMuted(m)}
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
            <Text style={styles.endedOver}>{`${formatClock(Math.floor(session.phaseElapsedMs / 1_000))} over`}</Text>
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
    store.recordStart(settings);
    controller.start(taskTimerDefinition(settings)).catch((e: unknown) => {
      console.warn('Could not start the task', e);
    });
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.settings}
        contentContainerStyle={styles.settingsContent}
        keyboardShouldPersistTaps="handled"
      >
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

        {settings.split === 'custom' ? (
          <Text
            style={[styles.customTotal, { color }]}
          >{`Total ${formatCompactDuration(taskTotalSec(settings))}`}</Text>
        ) : (
          <Stepper
            label="Total"
            value={formatCompactDuration(settings.totalSec)}
            canDecrease={canAdjust(settings, 'totalSec', -1)}
            canIncrease={canAdjust(settings, 'totalSec', 1)}
            onChange={(dir) => store.update((v) => ({ ...v, settings: adjust(v.settings, 'totalSec', dir) }))}
          />
        )}

        <View style={styles.splitRow}>
          {(
            [
              ['every', 'Remind every'],
              ['equal', 'Split into'],
              ['custom', 'Custom'],
            ] as const
          ).map(([mode, label]) => {
            const selected = settings.split === mode;
            return (
              <Pressable
                key={mode}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                onPress={() => store.update((v) => ({ ...v, settings: setSplit(v.settings, mode) }))}
                style={({ pressed }) => [
                  styles.splitButton,
                  {
                    backgroundColor: selected ? '#FF7A45' : inputBg,
                    borderColor: selected ? '#FF7A45' : border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.splitText, { color: selected ? '#0E1116' : color }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {settings.split === 'every' ? (
          <>
            <View style={styles.quickRow}>
              {QUICK_INTERVALS.map((sec) => {
                const { selected, disabled } = quickState(settings, sec);
                const label = `${sec / 60} min`;
                return (
                  <Pressable
                    key={sec}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected, disabled }}
                    disabled={disabled}
                    onPress={() => store.update((v) => ({ ...v, settings: setInterval(v.settings, sec) }))}
                    style={({ pressed }) => [
                      styles.quickButton,
                      {
                        backgroundColor: selected ? '#FF7A45' : inputBg,
                        borderColor: selected ? '#FF7A45' : border,
                        opacity: disabled ? 0.35 : pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.quickText, { color: selected ? '#0E1116' : color }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Stepper
              label="Remind every"
              value={formatCompactDuration(settings.intervalSec)}
              canDecrease={canAdjust(settings, 'intervalSec', -1)}
              canIncrease={canAdjust(settings, 'intervalSec', 1)}
              onChange={(dir) => store.update((v) => ({ ...v, settings: adjust(v.settings, 'intervalSec', dir) }))}
            />
          </>
        ) : settings.split === 'custom' ? (
          <View style={styles.customChunks}>
            {(settings.customChunksSec ?? []).map((sec, i) => {
              const label = `Chunk ${i + 1}`;
              const canRemove = canRemoveChunk(settings, i);
              return (
                <View key={i} style={styles.chunkRow}>
                  <View style={styles.chunkStepper}>
                    <Stepper
                      label={label}
                      value={formatCompactDuration(sec)}
                      canDecrease={canAdjustChunk(settings, i, -1)}
                      canIncrease={canAdjustChunk(settings, i, 1)}
                      onChange={(dir) => store.update((v) => ({ ...v, settings: adjustChunk(v.settings, i, dir) }))}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${label}`}
                    accessibilityState={{ disabled: !canRemove }}
                    disabled={!canRemove}
                    hitSlop={8}
                    onPress={() => store.update((v) => ({ ...v, settings: removeChunk(v.settings, i) }))}
                    style={({ pressed }) => [
                      styles.removeButton,
                      { borderColor: border, opacity: !canRemove ? 0.35 : pressed ? 0.75 : 1 },
                    ]}
                  >
                    <Text style={[styles.removeText, { color }]}>×</Text>
                  </Pressable>
                </View>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add chunk"
              accessibilityState={{ disabled: !canAddChunk(settings) }}
              disabled={!canAddChunk(settings)}
              onPress={() => store.update((v) => ({ ...v, settings: addChunk(v.settings) }))}
              style={({ pressed }) => [
                styles.addButton,
                {
                  backgroundColor: inputBg,
                  borderColor: border,
                  opacity: !canAddChunk(settings) ? 0.35 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.quickText, { color }]}>Add chunk</Text>
            </Pressable>
          </View>
        ) : (
          <Stepper
            label="Split into"
            value={`${settings.chunkCount} parts`}
            canDecrease={canAdjust(settings, 'chunkCount', -1)}
            canIncrease={canAdjust(settings, 'chunkCount', 1)}
            onChange={(dir) => store.update((v) => ({ ...v, settings: adjust(v.settings, 'chunkCount', dir) }))}
          />
        )}

        <Text style={[styles.summary, { color }]}>{chunkSummary(settings)}</Text>

        <View style={styles.switches}>
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color }]}>Warn 5 minutes before the end</Text>
            <Switch
              accessibilityLabel="Warn 5 minutes before the end"
              value={settings.warnFiveMin}
              onValueChange={(val) => store.update((v) => ({ ...v, settings: { ...v.settings, warnFiveMin: val } }))}
            />
          </View>
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color }]}>Vibrate only</Text>
            <Switch
              accessibilityLabel="Vibrate only"
              value={settings.vibrateOnly}
              onValueChange={(val) => store.update((v) => ({ ...v, settings: setVibrateOnly(v.settings, val) }))}
            />
          </View>
        </View>

        {recent.length > 0 ? (
          <View style={styles.recent}>
            <Text style={[styles.label, { color }]}>Recent</Text>
            {recent.map((entry, i) => {
              const rowText = formatRecentRow(entry);
              return (
                <Pressable
                  key={`${i}-${rowText}`}
                  accessibilityRole="button"
                  accessibilityLabel={rowText}
                  onPress={() => store.applyRecent(i)}
                  style={({ pressed }) => [
                    styles.recentRow,
                    { backgroundColor: inputBg, borderColor: border, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Text style={[styles.recentText, { color }]}>{rowText}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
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
  settingsContent: { gap: 12 },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
  },
  splitRow: { flexDirection: 'row', gap: 8 },
  splitButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  splitText: { fontSize: 15, fontWeight: '600' },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickText: { fontSize: 14, fontWeight: '600' },
  customTotal: { fontSize: 16, fontWeight: '600', paddingVertical: 6 },
  customChunks: { gap: 4 },
  chunkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chunkStepper: { flex: 1 },
  removeButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { fontSize: 22, fontWeight: '600', lineHeight: 24 },
  addButton: { paddingVertical: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center', marginTop: 4 },
  summary: { fontSize: 15, opacity: 0.75, textAlign: 'center', paddingVertical: 4 },
  switches: { gap: 12, paddingTop: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchLabel: { fontSize: 16, flex: 1 },
  recent: { gap: 8, paddingTop: 8 },
  recentRow: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  recentText: { fontSize: 15 },
  endedContainer: { flex: 1, padding: 24, justifyContent: 'space-between' },
  ended: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  endedTitle: { fontSize: 28, fontWeight: '700' },
  endedElapsed: { fontSize: 44, fontWeight: '300', fontVariant: ['tabular-nums'] },
  endedOver: { color: '#FF7A45', fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  start: { backgroundColor: '#FF7A45', borderRadius: 14, paddingVertical: 18, alignItems: 'center' },
  startText: { color: '#0E1116', fontSize: 20, fontWeight: '700' },
});
