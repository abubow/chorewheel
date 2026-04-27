import React, { useState } from 'react';
import { View, ScrollView, TextInput, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { Body, Button, Caption, H1, H3, Card, Screen } from '../components/ui';
import { api } from '../api';
import { useAuth } from '../auth';

type Slot = { name: string; pin: string };

export default function AdminSetupScreen() {
  const { refresh } = useAuth();
  const [token, setToken] = useState('');
  const [slots, setSlots] = useState<Slot[]>([
    { name: '', pin: '' }, { name: '', pin: '' },
    { name: '', pin: '' }, { name: '', pin: '' },
  ]);
  const [busy, setBusy] = useState(false);

  function setSlot(i: number, patch: Partial<Slot>) {
    setSlots((s) => s.map((x, j) => (i === j ? { ...x, ...patch } : x)));
  }

  async function submit() {
    for (const s of slots) {
      if (!s.name.trim() || !/^\d{4}$/.test(s.pin)) {
        Alert.alert('Invalid', 'Each roommate needs a name and a 4-digit PIN.');
        return;
      }
    }
    if (!token) {
      Alert.alert('Missing token', 'Enter the admin setup token from the server .env file.');
      return;
    }
    setBusy(true);
    try {
      await api('/admin/setup', {
        method: 'POST',
        authed: false,
        body: {
          token,
          users: slots.map((s, i) => ({ name: s.name.trim(), pin: s.pin, rotation_idx: i })),
        },
      });
      await refresh();
    } catch (err: any) {
      Alert.alert('Setup failed', err?.payload?.error || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 40 }}>
          <H1>One-time setup</H1>
          <Body dim style={{ marginTop: 6 }}>
            Configure the 4 roommates. The first listed gets task #1 in week 1, and rotation goes from there.
          </Body>

          <Card style={{ marginTop: 20 }}>
            <Caption>Admin setup token</Caption>
            <TextInput
              value={token}
              onChangeText={setToken}
              placeholder="from server .env"
              placeholderTextColor={theme.colors.textFaint}
              secureTextEntry
              autoCapitalize="none"
              style={styles.input}
            />
          </Card>

          {slots.map((s, i) => (
            <Card key={i} style={{ marginTop: 14 }}>
              <H3>Roommate {i + 1}</H3>
              <Caption style={{ marginTop: 10 }}>Name</Caption>
              <TextInput
                value={s.name}
                onChangeText={(v) => setSlot(i, { name: v })}
                placeholder="Alex"
                placeholderTextColor={theme.colors.textFaint}
                style={styles.input}
              />
              <Caption style={{ marginTop: 10 }}>4-digit PIN</Caption>
              <TextInput
                value={s.pin}
                onChangeText={(v) => setSlot(i, { pin: v.replace(/\D/g, '').slice(0, 4) })}
                placeholder="1234"
                placeholderTextColor={theme.colors.textFaint}
                keyboardType="number-pad"
                secureTextEntry
                style={styles.input}
              />
            </Card>
          ))}

          <Button
            title="Create roommates"
            onPress={submit}
            loading={busy}
            style={{ marginTop: 22 }}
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
});
