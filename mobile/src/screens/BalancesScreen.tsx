import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { Avatar, Body, Button, Card, Caption, H1, H2, H3, Pill, Screen } from '../components/ui';
import { api } from '../api';
import { useAuth } from '../auth';
import type { BalancesResp } from '../types';

export default function BalancesScreen() {
  const { me } = useAuth();
  const [data, setData] = useState<BalancesResp | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [settling, setSettling] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<BalancesResp>('/balances');
      setData(r);
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load]);

  async function refresh() { setRefreshing(true); await load(); setRefreshing(false); }

  async function settle(fromUserId: number, amount: number) {
    Alert.alert(
      'Mark as paid?',
      `Confirm that you've received €${(amount / 100).toFixed(2)} from ${userName(fromUserId)}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm', onPress: async () => {
            setSettling(fromUserId);
            try {
              await api('/balances/settle', { method: 'POST', body: { fromUserId, amount_cents: amount } });
              await load();
            } catch (err: any) {
              Alert.alert('Error', err?.payload?.error || err.message);
            } finally { setSettling(null); }
          }
        },
      ]
    );
  }

  function userName(id: number) {
    return data?.users.find((u) => u.id === id)?.name || '—';
  }
  function userIdx(id: number) {
    return data?.users.findIndex((u) => u.id === id) ?? 0;
  }

  if (!data || !me) return null;

  const owedToMe = data.debts.filter((d) => d.to === me.user.id);
  const iOwe = data.debts.filter((d) => d.from === me.user.id);
  const otherDebts = data.debts.filter((d) => d.from !== me.user.id && d.to !== me.user.id);

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        >
          <Caption>Net debts</Caption>
          <H1>Money</H1>

          <Card style={{ marginTop: 18 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View>
                <Caption>You're owed</Caption>
                <H2 style={{ color: theme.colors.success, marginTop: 4 }}>
                  €{(data.me.totalOwedToMe / 100).toFixed(2)}
                </H2>
              </View>
              <View>
                <Caption>You owe</Caption>
                <H2 style={{ color: theme.colors.danger, marginTop: 4 }}>
                  €{(data.me.totalIOwe / 100).toFixed(2)}
                </H2>
              </View>
              <View>
                <Caption>Net</Caption>
                <H2 style={{ marginTop: 4, color: data.me.net >= 0 ? theme.colors.success : theme.colors.danger }}>
                  {data.me.net >= 0 ? '+' : '−'}€{(Math.abs(data.me.net) / 100).toFixed(2)}
                </H2>
              </View>
            </View>
          </Card>

          {owedToMe.length > 0 && (
            <>
              <H3 style={{ marginTop: 26, marginBottom: 8 }}>Owed to you</H3>
              {owedToMe.map((d) => (
                <Card key={`o-${d.from}`} style={{ marginTop: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Avatar name={userName(d.from)} rotationIdx={userIdx(d.from)} size={40} />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <H3>{userName(d.from)}</H3>
                      <Caption style={{ marginTop: 2 }}>owes you</Caption>
                    </View>
                    <H2 style={{ color: theme.colors.success }}>€{(d.amount_cents / 100).toFixed(2)}</H2>
                  </View>
                  <Button
                    title="Mark as paid"
                    variant="primary"
                    onPress={() => settle(d.from, d.amount_cents)}
                    loading={settling === d.from}
                    style={{ marginTop: 12 }}
                    icon="✓"
                  />
                </Card>
              ))}
            </>
          )}

          {iOwe.length > 0 && (
            <>
              <H3 style={{ marginTop: 26, marginBottom: 8 }}>You owe</H3>
              {iOwe.map((d) => (
                <Card key={`i-${d.to}`} style={{ marginTop: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Avatar name={userName(d.to)} rotationIdx={userIdx(d.to)} size={40} />
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <H3>{userName(d.to)}</H3>
                      <Caption style={{ marginTop: 2 }}>you owe them</Caption>
                    </View>
                    <H2 style={{ color: theme.colors.danger }}>€{(d.amount_cents / 100).toFixed(2)}</H2>
                  </View>
                </Card>
              ))}
            </>
          )}

          {otherDebts.length > 0 && (
            <>
              <H3 style={{ marginTop: 26, marginBottom: 8 }}>Between others</H3>
              {otherDebts.map((d, i) => (
                <View key={i} style={styles.otherRow}>
                  <Body>{userName(d.from)}</Body>
                  <Caption>→</Caption>
                  <Body>{userName(d.to)}</Body>
                  <Body style={{ marginLeft: 'auto', color: theme.colors.textDim }}>
                    €{(d.amount_cents / 100).toFixed(2)}
                  </Body>
                </View>
              ))}
            </>
          )}

          {data.debts.length === 0 && (
            <Card style={{ marginTop: 22 }}>
              <Body>All settled. 🎉</Body>
            </Card>
          )}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  otherRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 8,
  },
});
