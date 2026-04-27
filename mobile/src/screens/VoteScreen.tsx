import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme, iconForTask } from '../theme';
import { Avatar, Body, Button, Card, Caption, H1, H3, Pill, Screen } from '../components/ui';
import { api } from '../api';
import { useAuth } from '../auth';

type Offender = {
  user_id: number;
  name: string;
  tasks: { id: number; task: string }[];
  votes: { voter_id: number; choice: 'excuse' | 'penalise' }[];
};

export default function VoteScreen() {
  const { me } = useAuth();
  const [data, setData] = useState<{ week: any; offenders: Offender[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ week: any; offenders: Offender[] }>('/votes/active');
      setData(r);
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function vote(offenderId: number, choice: 'excuse' | 'penalise') {
    if (!data?.week) return;
    setSubmitting(`${offenderId}-${choice}`);
    try {
      await api('/votes', {
        method: 'POST',
        body: { weekId: data.week.id, offenderId, choice },
      });
      await load();
    } catch (err: any) {
      Alert.alert('Vote failed', err?.payload?.error || err.message);
    } finally {
      setSubmitting(null);
    }
  }

  const offenders = data?.offenders || [];

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        >
          <Caption>Voting window</Caption>
          <H1>Cast your votes</H1>
          {data?.week?.voting_deadline && (
            <Body dim style={{ marginTop: 6 }}>
              Closes {new Date(data.week.voting_deadline).toLocaleString()}
            </Body>
          )}

          {offenders.length === 0 ? (
            <Card style={{ marginTop: 22 }}>
              <Body>No active votes. Everyone's on track 👏</Body>
            </Card>
          ) : (
            <View style={{ marginTop: 18, gap: 14 }}>
              {offenders.map((o) => {
                const myVote = o.votes.find((v) => v.voter_id === me?.user.id)?.choice;
                const excused = o.votes.filter((v) => v.choice === 'excuse').length;
                const penalised = o.votes.filter((v) => v.choice === 'penalise').length;
                const isMe = o.user_id === me?.user.id;
                return (
                  <Card key={o.user_id}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Avatar name={o.name} rotationIdx={o.user_id % 4} size={40} />
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <H3>{o.name}{isMe ? ' (you)' : ''}</H3>
                        <Caption style={{ marginTop: 2 }}>
                          Missed: {o.tasks.map((t) => `${iconForTask(t.task)} ${t.task}`).join(', ')}
                        </Caption>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      <Pill label={`${excused} excuse`} color={theme.colors.successSoft} fg={theme.colors.success} />
                      <Pill label={`${penalised} penalise`} color={theme.colors.dangerSoft} fg={theme.colors.danger} />
                      {myVote && (
                        <Pill label={`You: ${myVote}`} color={theme.colors.accentSoft} fg={theme.colors.text} />
                      )}
                    </View>

                    {!isMe && (
                      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                        <Button
                          title={myVote === 'excuse' ? '✓ Excused' : 'Excuse'}
                          variant={myVote === 'excuse' ? 'secondary' : 'primary'}
                          onPress={() => vote(o.user_id, 'excuse')}
                          loading={submitting === `${o.user_id}-excuse`}
                          style={{ flex: 1 }}
                        />
                        <Button
                          title={myVote === 'penalise' ? '✓ Penalised' : 'Penalise'}
                          variant={myVote === 'penalise' ? 'secondary' : 'danger'}
                          onPress={() => vote(o.user_id, 'penalise')}
                          loading={submitting === `${o.user_id}-penalise`}
                          style={{ flex: 1 }}
                        />
                      </View>
                    )}
                  </Card>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}
