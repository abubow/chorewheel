import React, { useCallback, useEffect, useState } from 'react';
import {
  View, ScrollView, TextInput, RefreshControl, Alert, StyleSheet, TouchableOpacity, Modal, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { theme } from '../theme';
import { Avatar, Body, Button, Card, Caption, H1, H2, H3, Pill, Screen, Divider } from '../components/ui';
import { api, apiUpload } from '../api';
import { useAuth } from '../auth';
import type { ShoppingItem, RoomMate } from '../types';

export default function ShoppingScreen() {
  const { me } = useAuth();
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [users, setUsers] = useState<RoomMate[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [buyTarget, setBuyTarget] = useState<ShoppingItem | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([
        api<{ items: ShoppingItem[] }>('/shopping'),
        api<{ users: RoomMate[] }>('/users'),
      ]);
      setItems(a.items || []);
      setUsers(b.users || []);
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load]);

  async function refresh() {
    setRefreshing(true); await load(); setRefreshing(false);
  }

  async function addItem() {
    if (!name.trim()) return;
    setAdding(true);
    try {
      await api('/shopping', { method: 'POST', body: { name, note } });
      setName(''); setNote('');
      await load();
    } catch (err: any) {
      Alert.alert('Error', err?.payload?.error || err.message);
    } finally { setAdding(false); }
  }

  async function claim(id: number) {
    try { await api(`/shopping/${id}/claim`, { method: 'POST' }); load(); } catch {}
  }
  async function unclaim(id: number) {
    try { await api(`/shopping/${id}/unclaim`, { method: 'POST' }); load(); } catch {}
  }
  async function archive(id: number) {
    try { await api(`/shopping/${id}/archive`, { method: 'POST' }); load(); } catch {}
  }

  function userName(id: number | null) {
    return users.find((u) => u.id === id)?.name || '—';
  }
  function userIdx(id: number | null) {
    return users.find((u) => u.id === id)?.rotation_idx ?? 0;
  }

  const open = items.filter((i) => i.status === 'open');
  const claimed = items.filter((i) => i.status === 'claimed');
  const bought = items.filter((i) => i.status === 'bought');

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        >
          <Caption>Shared list</Caption>
          <H1>Shopping</H1>

          <Card style={{ marginTop: 18 }}>
            <Caption>Add an item</Caption>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Milk"
              placeholderTextColor={theme.colors.textFaint}
              style={styles.input}
            />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Optional note (size, brand…)"
              placeholderTextColor={theme.colors.textFaint}
              style={[styles.input, { marginTop: 8 }]}
            />
            <Button title="Add" onPress={addItem} loading={adding} style={{ marginTop: 12 }} />
          </Card>

          {open.length > 0 && <Section title="Needed" />}
          {open.map((item) => (
            <Card key={item.id} style={{ marginTop: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <H3>{item.name}</H3>
                  {item.note ? <Body dim style={{ marginTop: 2 }}>{item.note}</Body> : null}
                  <Caption style={{ marginTop: 6 }}>added by {userName(item.added_by)}</Caption>
                </View>
                <Button title="I'll buy" variant="primary" onPress={() => claim(item.id)} icon="🛒" />
              </View>
            </Card>
          ))}

          {claimed.length > 0 && <Section title="Being bought" />}
          {claimed.map((item) => {
            const isMe = item.claimed_by === me?.user.id;
            return (
              <Card key={item.id} style={{ marginTop: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar name={userName(item.claimed_by)} rotationIdx={userIdx(item.claimed_by)} size={36} />
                  <View style={{ marginLeft: 12, flex: 1 }}>
                    <H3>{item.name}</H3>
                    <Caption style={{ marginTop: 2 }}>{userName(item.claimed_by)} is buying</Caption>
                  </View>
                </View>
                {isMe && (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Button title="Mark bought" variant="primary" onPress={() => setBuyTarget(item)} style={{ flex: 1 }} />
                    <Button title="Unclaim" variant="ghost" onPress={() => unclaim(item.id)} />
                  </View>
                )}
              </Card>
            );
          })}

          {bought.length > 0 && <Section title="Recent purchases" />}
          {bought.map((item) => (
            <Card key={item.id} style={{ marginTop: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Avatar name={userName(item.claimed_by)} rotationIdx={userIdx(item.claimed_by)} size={36} />
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <H3>{item.name}</H3>
                  <Caption style={{ marginTop: 2 }}>
                    €{((item.cost_cents || 0) / 100).toFixed(2)} · paid by {userName(item.claimed_by)}
                  </Caption>
                </View>
                {item.receipt_url && <Image source={{ uri: item.receipt_url }} style={styles.thumb} />}
              </View>
              <Divider />
              <Caption>Splits</Caption>
              <View style={{ marginTop: 6, gap: 6 }}>
                {item.splits.map((s) => (
                  <View key={s.user_id} style={styles.splitRow}>
                    <Body>{s.user_name}</Body>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Body>€{(s.share_cents / 100).toFixed(2)}</Body>
                      {s.paid
                        ? <Pill label="paid" color={theme.colors.successSoft} fg={theme.colors.success} />
                        : <Pill label="owes" color={theme.colors.dangerSoft} fg={theme.colors.danger} />}
                    </View>
                  </View>
                ))}
              </View>
              <TouchableOpacity onPress={() => archive(item.id)} style={{ marginTop: 10 }}>
                <Caption style={{ textAlign: 'right', color: theme.colors.textFaint }}>archive →</Caption>
              </TouchableOpacity>
            </Card>
          ))}
        </ScrollView>
      </SafeAreaView>

      {buyTarget && (
        <BuyModal
          item={buyTarget}
          onClose={() => setBuyTarget(null)}
          onDone={async () => { setBuyTarget(null); await load(); }}
        />
      )}
    </Screen>
  );
}

function Section({ title }: { title: string }) {
  return <H2 style={{ marginTop: 26, marginBottom: 6 }}>{title}</H2>;
}

function BuyModal({ item, onClose, onDone }: { item: ShoppingItem; onClose: () => void; onDone: () => void }) {
  const [cost, setCost] = useState('');
  const [receipt, setReceipt] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function pickReceipt() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.6 });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    setReceipt({
      uri: a.uri,
      name: a.fileName || `receipt-${Date.now()}.jpg`,
      type: a.mimeType || 'image/jpeg',
    });
  }

  async function submit() {
    const num = Number(cost.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) return Alert.alert('Invalid', 'Enter a cost');
    setBusy(true);
    try {
      const parts: any = { cost: num.toFixed(2) };
      if (receipt) parts.receipt = receipt;
      await apiUpload(`/shopping/${item.id}/buy`, parts);
      onDone();
    } catch (err: any) {
      Alert.alert('Error', err?.payload?.error || err.message);
    } finally { setBusy(false); }
  }

  return (
    <Modal animationType="slide" transparent onRequestClose={onClose}>
      <View style={modalStyles.backdrop}>
        <View style={modalStyles.sheet}>
          <H2>Mark "{item.name}" as bought</H2>
          <Caption style={{ marginTop: 12 }}>Total cost (€)</Caption>
          <TextInput
            value={cost}
            onChangeText={setCost}
            placeholder="12.40"
            placeholderTextColor={theme.colors.textFaint}
            keyboardType="decimal-pad"
            style={styles.input}
          />
          <Button
            title={receipt ? '✓ Receipt selected' : 'Add receipt photo (optional)'}
            variant="ghost"
            onPress={pickReceipt}
            style={{ marginTop: 12 }}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
            <Button title="Cancel" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
            <Button title="Confirm" onPress={submit} loading={busy} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: theme.colors.bgInput,
    color: theme.colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: theme.radius.md,
    fontSize: 16,
    marginTop: 6,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  thumb: { width: 44, height: 44, borderRadius: 8, marginLeft: 8 },
  splitRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 4,
  },
});

const modalStyles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000a', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: theme.colors.bgCard,
    padding: 22, paddingBottom: 36,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: theme.colors.border,
  },
});
