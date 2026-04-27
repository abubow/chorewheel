import React, { useEffect, useState } from 'react';
import { View, ScrollView, Image, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme, iconForTask } from '../theme';
import { Body, Card, Caption, H2, H3, Pill, Screen } from '../components/ui';
import { api } from '../api';
import type { Week } from '../types';

export default function HistoryScreen() {
  const [weeks, setWeeks] = useState<Week[]>([]);

  useEffect(() => {
    api<{ weeks: Week[] }>('/tasks/history?limit=20')
      .then((r) => setWeeks(r.weeks || []))
      .catch(() => {});
  }, []);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          {weeks.length === 0 && <Body dim>No past weeks yet.</Body>}
          {weeks.map((w) => (
            <View key={w.id} style={{ marginBottom: 18 }}>
              <Caption>{formatRange(w.start_date)}</Caption>
              <H2 style={{ marginTop: 4, marginBottom: 10 }}>Week {w.id.split('-W')[1]?.split('-F')[0]}</H2>
              <Card>
                <View style={{ gap: 8 }}>
                  {w.assignments.map((a) => (
                    <View key={a.id} style={styles.row}>
                      <Body style={{ fontSize: 22 }}>{iconForTask(a.task)}</Body>
                      <View style={{ marginLeft: 10, flex: 1 }}>
                        <Body style={{ fontWeight: '700' }}>{a.task}</Body>
                        <Caption style={{ marginTop: 2 }}>{a.user_name}</Caption>
                      </View>
                      {a.photo_url && <Image source={{ uri: a.photo_url }} style={styles.thumb} />}
                      <Pill
                        label={a.status}
                        color={statusColor(a.status) + '22'}
                        fg={statusColor(a.status)}
                        style={{ marginLeft: 10 }}
                      />
                    </View>
                  ))}
                </View>
              </Card>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

function statusColor(s: string) {
  return s === 'done' ? theme.colors.success
    : s === 'penalised' ? theme.colors.danger
    : s === 'excused' ? theme.colors.info
    : s === 'missed' ? theme.colors.warning
    : theme.colors.textDim;
}
function formatRange(start: string) {
  try {
    const d = new Date(start);
    const end = new Date(d.getTime() + 3 * 24 * 60 * 60 * 1000);
    return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  } catch { return start; }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  thumb: { width: 36, height: 36, borderRadius: 8, marginLeft: 8 },
});
