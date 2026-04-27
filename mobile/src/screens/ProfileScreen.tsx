import React, { useState } from 'react';
import {
  View, ScrollView, TextInput, Alert, StyleSheet, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { theme } from '../theme';
import {
  Avatar, Body, Button, Card, Caption, H1, H3, Pill, Screen,
} from '../components/ui';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';

type User = { id: number; name: string; rotation_idx: number };

export default function ProfileScreen() {
  const { me, refresh, signOut } = useAuth();
  const nav = useNavigation<any>();

  // ── Own PIN ──────────────────────────────────────────────
  const [newPin, setNewPin] = useState('');
  const [busyPin, setBusyPin] = useState(false);

  // ── Vacation ─────────────────────────────────────────────
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busyVac, setBusyVac] = useState(false);

  // ── Admin panel ──────────────────────────────────────────
  const [adminToken, setAdminToken] = useState('');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [adminBusy, setAdminBusy] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [adminNewPin, setAdminNewPin] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);

  if (!me) return null;

  // ── Handlers ─────────────────────────────────────────────

  async function changeOwnPin() {
    if (!/^\d{4}$/.test(newPin)) return Alert.alert('Invalid', 'PIN must be 4 digits');
    setBusyPin(true);
    try {
      await api('/users/me/pin', { method: 'PATCH', body: { newPin } });
      setNewPin('');
      Alert.alert('Done', 'Your PIN has been updated.');
    } catch (err: any) {
      Alert.alert('Error', err?.payload?.error || err.message);
    } finally { setBusyPin(false); }
  }

  async function addVacation() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      return Alert.alert('Invalid', 'Use format YYYY-MM-DD');
    }
    setBusyVac(true);
    try {
      await api('/users/me/vacations', { method: 'POST', body: { start, end } });
      setStart(''); setEnd('');
      await refresh();
    } catch (err: any) {
      Alert.alert('Error', err?.payload?.error || err.message);
    } finally { setBusyVac(false); }
  }

  async function removeVacation(id: number) {
    try {
      await api(`/users/me/vacations/${id}`, { method: 'DELETE' });
      await refresh();
    } catch {}
  }

  async function unlockAdmin() {
    if (!adminToken.trim()) return;
    setAdminBusy(true);
    try {
      const r = await api<{ users: User[] }>('/admin/users', {
        authed: false,
        headers: { Authorization: `Bearer ${adminToken.trim()}` },
      });
      setAdminUsers(r.users);
      setAdminUnlocked(true);
    } catch (err: any) {
      const e = err as ApiError;
      if (e.status === 403) Alert.alert('Wrong token', 'The admin token is incorrect.');
      else Alert.alert('Error', e.message);
    } finally { setAdminBusy(false); }
  }

  async function adminChangePin() {
    if (!selectedUser) return Alert.alert('Select a user first');
    if (!/^\d{4}$/.test(adminNewPin)) return Alert.alert('Invalid', 'PIN must be 4 digits');
    setAdminSaving(true);
    try {
      await api(`/admin/users/${selectedUser.id}/pin`, {
        method: 'PATCH',
        authed: false,
        body: { token: adminToken.trim(), newPin: adminNewPin },
      });
      setAdminNewPin('');
      setSelectedUser(null);
      Alert.alert('Done', `PIN updated for ${selectedUser.name}.`);
    } catch (err: any) {
      Alert.alert('Error', err?.payload?.error || err.message);
    } finally { setAdminSaving(false); }
  }

  // ── Render ───────────────────────────────────────────────

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>

          {/* Header */}
          <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 24 }}>
            <Avatar name={me.user.name} rotationIdx={me.user.rotation_idx} size={80} />
            <H1 style={{ marginTop: 14 }}>{me.user.name}</H1>
            <Caption style={{ marginTop: 4 }}>Roommate #{me.user.rotation_idx + 1}</Caption>
          </View>

          {/* Own PIN */}
          <Card>
            <H3>🔐 Change my PIN</H3>
            <Caption style={{ marginTop: 14 }}>New 4-digit PIN</Caption>
            <TextInput
              value={newPin}
              onChangeText={(v) => setNewPin(v.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              secureTextEntry
              placeholder="••••"
              placeholderTextColor={theme.colors.textFaint}
              style={styles.input}
            />
            <Button
              title="Update my PIN"
              onPress={changeOwnPin}
              loading={busyPin}
              style={{ marginTop: 14 }}
            />
          </Card>

          {/* Vacation */}
          <Card style={{ marginTop: 16 }}>
            <H3>🌴 Vacation</H3>
            <Body dim style={{ marginTop: 4 }}>
              Mark days you'll be away — you'll be skipped in the rotation.
            </Body>

            {(me.vacations || []).length > 0 && (
              <View style={{ marginTop: 12, gap: 8 }}>
                {me.vacations.map((v) => (
                  <View key={v.id} style={styles.vacRow}>
                    <Body>{v.start} → {v.end}</Body>
                    <TouchableOpacity onPress={() => removeVacation(v.id)}>
                      <Pill label="Remove" color={theme.colors.dangerSoft} fg={theme.colors.danger} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <Caption style={{ marginTop: 14 }}>Start (YYYY-MM-DD)</Caption>
            <TextInput value={start} onChangeText={setStart} placeholder="2026-05-01"
              placeholderTextColor={theme.colors.textFaint} style={styles.input} />
            <Caption style={{ marginTop: 10 }}>End (YYYY-MM-DD)</Caption>
            <TextInput value={end} onChangeText={setEnd} placeholder="2026-05-08"
              placeholderTextColor={theme.colors.textFaint} style={styles.input} />
            <Button title="Add vacation" onPress={addVacation} loading={busyVac} style={{ marginTop: 14 }} />
          </Card>

          {/* Admin panel */}
          <Card style={{ marginTop: 16, borderColor: adminUnlocked ? theme.colors.warning : theme.colors.border }}>
            <H3>🛡️ Admin panel</H3>
            <Body dim style={{ marginTop: 4 }}>
              Change any roommate's PIN. Requires the admin setup token.
            </Body>

            {!adminUnlocked ? (
              <>
                <Caption style={{ marginTop: 14 }}>Admin token</Caption>
                <TextInput
                  value={adminToken}
                  onChangeText={setAdminToken}
                  placeholder="from .deploy/secrets.txt"
                  placeholderTextColor={theme.colors.textFaint}
                  autoCapitalize="none"
                  secureTextEntry
                  style={styles.input}
                />
                <Button
                  title="Unlock admin panel"
                  variant="secondary"
                  onPress={unlockAdmin}
                  loading={adminBusy}
                  style={{ marginTop: 14 }}
                  icon="🔓"
                />
              </>
            ) : (
              <>
                <View style={styles.unlockedBadge}>
                  <Pill label="Admin unlocked" color={theme.colors.warning + '33'} fg={theme.colors.warning} />
                  <TouchableOpacity onPress={() => {
                    setAdminUnlocked(false);
                    setAdminToken('');
                    setSelectedUser(null);
                    setAdminNewPin('');
                  }}>
                    <Caption style={{ color: theme.colors.textFaint, marginLeft: 8 }}>lock</Caption>
                  </TouchableOpacity>
                </View>

                <Caption style={{ marginTop: 16 }}>Select roommate</Caption>
                <View style={{ gap: 8, marginTop: 8 }}>
                  {adminUsers.map((u) => {
                    const active = selectedUser?.id === u.id;
                    return (
                      <TouchableOpacity
                        key={u.id}
                        onPress={() => { setSelectedUser(u); setAdminNewPin(''); }}
                        style={[
                          styles.userRow,
                          active && { borderColor: theme.colors.accent, borderWidth: 1.5 },
                        ]}
                        activeOpacity={0.7}
                      >
                        <Avatar name={u.name} rotationIdx={u.rotation_idx} size={36} />
                        <Body style={{ marginLeft: 12, flex: 1 }}>{u.name}</Body>
                        {active && <Pill label="selected" color={theme.colors.accentSoft} fg={theme.colors.text} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {selectedUser && (
                  <>
                    <Caption style={{ marginTop: 16 }}>New PIN for {selectedUser.name}</Caption>
                    <TextInput
                      value={adminNewPin}
                      onChangeText={(v) => setAdminNewPin(v.replace(/\D/g, '').slice(0, 4))}
                      keyboardType="number-pad"
                      secureTextEntry
                      placeholder="••••"
                      placeholderTextColor={theme.colors.textFaint}
                      style={styles.input}
                    />
                    <Button
                      title={`Update ${selectedUser.name}'s PIN`}
                      onPress={adminChangePin}
                      loading={adminSaving}
                      style={{ marginTop: 14 }}
                      icon="💾"
                    />
                  </>
                )}
              </>
            )}
          </Card>

          <Button
            title="Past weeks"
            variant="secondary"
            onPress={() => nav.navigate('History')}
            style={{ marginTop: 24 }}
            icon="📜"
          />
          <Button
            title="Sign out"
            variant="ghost"
            onPress={signOut}
            style={{ marginTop: 12 }}
          />
        </ScrollView>
      </SafeAreaView>
    </Screen>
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
  vacRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: theme.colors.bgElevated,
    paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: theme.radius.md,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  userRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.colors.bgElevated,
    paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: theme.radius.md,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  unlockedBadge: {
    flexDirection: 'row', alignItems: 'center', marginTop: 12,
  },
});
