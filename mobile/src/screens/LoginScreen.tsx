import React, { useEffect, useState } from 'react';
import {
  View, ScrollView, TouchableOpacity, StyleSheet, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth';
import { api, ApiError } from '../api';
import { theme } from '../theme';
import { Avatar, Button, Body, H1, H2, Caption, H3, Card, Pill, Screen } from '../components/ui';
import { PinPad } from '../components/PinPad';

type RoomMate = { id: number; name: string; rotation_idx: number };

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [users, setUsers] = useState<RoomMate[]>([]);
  const [selected, setSelected] = useState<RoomMate | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  useEffect(() => {
    api<{ users: RoomMate[] }>('/auth/users', { authed: false })
      .then((r) => setUsers(r.users))
      .catch(() => {});
  }, []);

  async function attempt(p: string) {
    if (!selected) return;
    setBusy(true); setError(null);
    try {
      await signIn(selected.id, p);
    } catch (err) {
      const e = err as ApiError;
      setError(e?.payload?.error === 'invalid_credentials' ? 'Wrong PIN' : (e.message || 'Login failed'));
      setPin('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 40 }}>
          <H1 style={{ marginTop: 12 }}>ChoreWheel</H1>
          <Body dim style={{ marginTop: 6, marginBottom: 24 }}>
            {selected ? `Welcome back, ${selected.name}` : 'Pick your profile'}
          </Body>

          {!selected ? (
            <View style={{ gap: 12 }}>
              {users.map((u) => (
                <TouchableOpacity
                  key={u.id}
                  onPress={() => setSelected(u)}
                  activeOpacity={0.7}
                  style={styles.userRow}
                >
                  <Avatar name={u.name} rotationIdx={u.rotation_idx} size={48} />
                  <View style={{ marginLeft: 14 }}>
                    <H3>{u.name}</H3>
                    <Caption>Tap to sign in</Caption>
                  </View>
                </TouchableOpacity>
              ))}
              {users.length === 0 && <Body dim>Loading roommates…</Body>}

              {/* Admin entry */}
              <TouchableOpacity
                onPress={() => setAdminOpen(true)}
                activeOpacity={0.7}
                style={[styles.userRow, styles.adminRow]}
              >
                <View style={styles.adminIcon}>
                  <Body style={{ fontSize: 22 }}>🛡️</Body>
                </View>
                <View style={{ marginLeft: 14 }}>
                  <H3 style={{ color: theme.colors.warning }}>Admin</H3>
                  <Caption>Manage roommate PINs</Caption>
                </View>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <View style={{ alignItems: 'center', marginBottom: 8 }}>
                <Avatar name={selected.name} rotationIdx={selected.rotation_idx} size={72} />
                <H3 style={{ marginTop: 12 }}>{selected.name}</H3>
              </View>
              <PinPad
                pin={pin}
                onChange={setPin}
                onSubmit={attempt}
                error={busy ? null : error}
              />
              <Button
                title="Choose different profile"
                variant="ghost"
                onPress={() => { setSelected(null); setPin(''); setError(null); }}
                style={{ marginTop: 18 }}
              />
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      <AdminModal visible={adminOpen} onClose={() => setAdminOpen(false)} />
    </Screen>
  );
}

// ── Admin modal ────────────────────────────────────────────────────────────────

function AdminModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [token, setToken] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [users, setUsers] = useState<RoomMate[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<RoomMate | null>(null);
  const [newPin, setNewPin] = useState('');
  const [saving, setSaving] = useState(false);

  function reset() {
    setToken(''); setUnlocked(false); setUsers([]);
    setSelected(null); setNewPin('');
  }

  async function unlock() {
    if (!token.trim()) return;
    setBusy(true);
    try {
      const r = await api<{ users: RoomMate[] }>('/admin/users', {
        authed: false,
        headers: { Authorization: `Bearer ${token.trim()}` },
      });
      setUsers(r.users);
      setUnlocked(true);
    } catch (err: any) {
      const e = err as ApiError;
      Alert.alert('Error', e.status === 403 ? 'Wrong admin token.' : e.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePin() {
    if (!selected) return Alert.alert('Select a user first');
    if (!/^\d{4}$/.test(newPin)) return Alert.alert('Invalid', 'PIN must be 4 digits');
    setSaving(true);
    try {
      await api(`/admin/users/${selected.id}/pin`, {
        method: 'PATCH',
        authed: false,
        body: { token: token.trim(), newPin },
      });
      setNewPin('');
      setSelected(null);
      Alert.alert('Done', `PIN updated for ${selected.name}.`);
    } catch (err: any) {
      Alert.alert('Error', err?.payload?.error || err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={() => { reset(); onClose(); }}
    >
      <View style={modal.backdrop}>
        <SafeAreaView style={{ flex: 1, justifyContent: 'flex-end' }}>
          <View style={modal.sheet}>
            <View style={modal.handle} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <H2 style={{ flex: 1 }}>🛡️ Admin panel</H2>
              {unlocked && (
                <Pill label="Unlocked" color={theme.colors.warning + '33'} fg={theme.colors.warning} />
              )}
            </View>
            <Body dim style={{ marginBottom: 16 }}>
              {unlocked ? 'Pick a roommate and set their new PIN.' : 'Enter the admin token to manage PINs.'}
            </Body>

            {!unlocked ? (
              <>
                <Caption>Admin token</Caption>
                <TextInput
                  value={token}
                  onChangeText={setToken}
                  placeholder="paste token here"
                  placeholderTextColor={theme.colors.textFaint}
                  autoCapitalize="none"
                  secureTextEntry
                  style={styles.input}
                />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <Button title="Cancel" variant="ghost" onPress={() => { reset(); onClose(); }} style={{ flex: 1 }} />
                  <Button title="Unlock" onPress={unlock} loading={busy} style={{ flex: 1 }} icon="🔓" />
                </View>
              </>
            ) : (
              <>
                <Caption style={{ marginBottom: 8 }}>Select roommate</Caption>
                <View style={{ gap: 8 }}>
                  {users.map((u) => {
                    const active = selected?.id === u.id;
                    return (
                      <TouchableOpacity
                        key={u.id}
                        onPress={() => { setSelected(u); setNewPin(''); }}
                        activeOpacity={0.7}
                        style={[styles.userRow, active && { borderColor: theme.colors.accent, borderWidth: 1.5 }]}
                      >
                        <Avatar name={u.name} rotationIdx={u.rotation_idx} size={36} />
                        <Body style={{ marginLeft: 12, flex: 1 }}>{u.name}</Body>
                        {active && <Pill label="selected" color={theme.colors.accentSoft} fg={theme.colors.text} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {selected && (
                  <>
                    <Caption style={{ marginTop: 16 }}>New PIN for {selected.name}</Caption>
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
                      title={`Update ${selected.name}'s PIN`}
                      onPress={changePin}
                      loading={saving}
                      style={{ marginTop: 14 }}
                      icon="💾"
                    />
                  </>
                )}

                <Button
                  title="Close"
                  variant="ghost"
                  onPress={() => { reset(); onClose(); }}
                  style={{ marginTop: 16 }}
                />
              </>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.bgCard,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  adminRow: {
    marginTop: 8,
    borderColor: theme.colors.warning + '55',
    borderStyle: 'dashed',
  },
  adminIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.warning + '22',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
});

const modal = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000c',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.colors.bgCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    maxHeight: '90%',
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: theme.colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
});
