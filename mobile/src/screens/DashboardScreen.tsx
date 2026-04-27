import React, { useCallback, useEffect, useState } from 'react';
import {
  View, ScrollView, RefreshControl, StyleSheet, Image, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { theme, iconForTask, colorForUser } from '../theme';
import { Avatar, Body, Card, Caption, H1, H2, H3, Pill, Screen } from '../components/ui';
import { api } from '../api';
import { useAuth } from '../auth';
import type { Week, RoomMate } from '../types';

export default function DashboardScreen() {
  const { me } = useAuth();
  const nav = useNavigation<any>();
  const [week, setWeek] = useState<Week | null>(null);
  const [users, setUsers] = useState<RoomMate[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeVotes, setActiveVotes] = useState(0);

  const load = useCallback(async () => {
    try {
      const [w, u, av] = await Promise.all([
        api<{ week: Week | null }>('/tasks/current'),
        api<{ users: RoomMate[] }>('/users'),
        api<{ offenders: any[] }>('/votes/active'),
      ]);
      setWeek(w.week);
      setUsers(u.users);
      setActiveVotes((av.offenders || []).length);
    } catch (err) {
      // silent
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const myAssignments = week?.assignments.filter((a) => a.user_id === me?.user.id) || [];
  const pendingMine = myAssignments.filter((a) => a.status === 'pending').length;
  const doneCount = (week?.assignments || []).filter((a) => a.status === 'done').length;
  const totalCount = week?.assignments.length || 0;

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        >
          <View style={styles.header}>
            <View>
              <Caption>This week</Caption>
              <H1>{greeting()}, {me?.user.name}</H1>
            </View>
            <Avatar name={me?.user.name || ''} rotationIdx={me?.user.rotation_idx ?? 0} size={48} />
          </View>

          {/* Progress card */}
          <Card style={{ marginTop: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Caption>Cycle progress</Caption>
                <H2 style={{ marginTop: 2 }}>{doneCount}/{totalCount} done</H2>
              </View>
              <View style={styles.progressRing}>
                <Body style={{ fontWeight: '800' }}>
                  {totalCount ? Math.round((doneCount / totalCount) * 100) : 0}%
                </Body>
              </View>
            </View>
            <View style={styles.bar}>
              <View
                style={[
                  styles.barFill,
                  { width: `${totalCount ? (doneCount / totalCount) * 100 : 0}%` },
                ]}
              />
            </View>
          </Card>

          {pendingMine > 0 && (
            <TouchableOpacity activeOpacity={0.85} onPress={() => nav.navigate('Tasks')}>
              <Card style={{ marginTop: 14, borderColor: theme.colors.accent, borderWidth: 1.5 }}>
                <Caption style={{ color: theme.colors.accent }}>Action needed</Caption>
                <H3 style={{ marginTop: 4 }}>You have {pendingMine} task{pendingMine > 1 ? 's' : ''} pending</H3>
                <Body dim style={{ marginTop: 4 }}>Tap to complete →</Body>
              </Card>
            </TouchableOpacity>
          )}

          {activeVotes > 0 && (
            <TouchableOpacity activeOpacity={0.85} onPress={() => nav.navigate('Vote')}>
              <Card style={{ marginTop: 14, borderColor: theme.colors.warning, borderWidth: 1.5 }}>
                <Caption style={{ color: theme.colors.warning }}>Voting open</Caption>
                <H3 style={{ marginTop: 4 }}>{activeVotes} missed task{activeVotes > 1 ? 's' : ''} to vote on</H3>
                <Body dim style={{ marginTop: 4 }}>Excuse or penalise →</Body>
              </Card>
            </TouchableOpacity>
          )}

          <H2 style={{ marginTop: 24, marginBottom: 12 }}>Roommates</H2>
          <View style={{ gap: 10 }}>
            {users.map((u) => {
              const tasks = (week?.assignments || []).filter((a) => a.user_id === u.id);
              return <RoommateCard key={u.id} user={u} tasks={tasks} />;
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

function RoommateCard({ user, tasks }: { user: RoomMate; tasks: any[] }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar name={user.name} rotationIdx={user.rotation_idx} size={42} />
        <View style={{ marginLeft: 12, flex: 1 }}>
          <H3>{user.name}</H3>
          {user.on_vacation && <Pill label="🌴 Vacation" color={theme.colors.accentSoft} fg={theme.colors.text} style={{ marginTop: 4, alignSelf: 'flex-start' }} />}
        </View>
      </View>
      {tasks.length === 0 ? (
        <Body dim style={{ marginTop: 10 }}>No tasks this cycle</Body>
      ) : (
        <View style={{ marginTop: 12, gap: 8 }}>
          {tasks.map((t) => <TaskRow key={t.id} t={t} />)}
        </View>
      )}
    </Card>
  );
}

function TaskRow({ t }: { t: any }) {
  const status = t.status as string;
  const color =
    status === 'done' ? theme.colors.success :
    status === 'penalised' ? theme.colors.danger :
    status === 'excused' ? theme.colors.info :
    status === 'missed' ? theme.colors.warning :
    theme.colors.textDim;
  const label =
    status === 'done' ? 'Done' :
    status === 'penalised' ? 'Penalised' :
    status === 'excused' ? 'Excused' :
    status === 'missed' ? 'Missed' :
    'Pending';
  return (
    <View style={styles.taskRow}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
        <Body style={{ fontSize: 22 }}>{iconForTask(t.task)}</Body>
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Body style={{ fontWeight: '700' }}>{t.task}</Body>
          {!!t.is_penalty_task && (
            <Caption style={{ color: theme.colors.warning, marginTop: 2 }}>Penalty task</Caption>
          )}
        </View>
      </View>
      {t.photo_url && <Image source={{ uri: t.photo_url }} style={styles.thumb} />}
      <Pill label={label} color={`${color}22`} fg={color} style={{ marginLeft: 10 }} />
    </View>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Hey';
  return 'Good evening';
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  progressRing: {
    width: 56, height: 56, borderRadius: 28,
    borderWidth: 3, borderColor: theme.colors.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  bar: {
    marginTop: 14, height: 6, backgroundColor: theme.colors.bgInput,
    borderRadius: 3, overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: theme.colors.accent, borderRadius: 3 },
  taskRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.colors.bgElevated,
    borderRadius: theme.radius.md,
    paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  thumb: { width: 36, height: 36, borderRadius: 8, marginLeft: 8 },
});
