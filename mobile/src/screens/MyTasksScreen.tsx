import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl, StyleSheet, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { theme, iconForTask } from '../theme';
import { Body, Button, Card, Caption, H1, H2, H3, Pill, Screen } from '../components/ui';
import { api, apiUpload } from '../api';
import { useAuth } from '../auth';
import type { Week, Assignment } from '../types';

export default function MyTasksScreen() {
  const { me } = useAuth();
  const [week, setWeek] = useState<Week | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingId, setUploadingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ week: Week | null }>('/tasks/current');
      setWeek(r.week);
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function pickAndUpload(a: Assignment) {
    const choice = await new Promise<'camera' | 'library' | null>((resolve) => {
      Alert.alert('Add photo', 'Photo proof of the completed chore', [
        { text: 'Take photo', onPress: () => resolve('camera') },
        { text: 'Pick from library', onPress: () => resolve('library') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ]);
    });
    if (!choice) return;

    let result;
    if (choice === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert('Permission denied');
      result = await ImagePicker.launchCameraAsync({
        quality: 0.6, allowsEditing: false, mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Permission denied');
      result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.6, allowsEditing: false, mediaTypes: ImagePicker.MediaTypeOptions.Images,
      });
    }
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];

    setUploadingId(a.id);
    try {
      await apiUpload(`/tasks/${a.id}/complete`, {
        photo: {
          uri: asset.uri,
          name: asset.fileName || `photo-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        },
      });
      await load();
    } catch (err: any) {
      Alert.alert('Upload failed', err?.payload?.error || err.message || 'Try again');
    } finally {
      setUploadingId(null);
    }
  }

  const mine = (week?.assignments || []).filter((a) => a.user_id === me?.user.id);
  const pending = mine.filter((a) => a.status === 'pending');
  const finished = mine.filter((a) => a.status !== 'pending');

  return (
    <Screen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.colors.accent} />}
        >
          <Caption>This week</Caption>
          <H1>My tasks</H1>

          {mine.length === 0 && (
            <Card style={{ marginTop: 20 }}>
              <Body>No tasks assigned this cycle. Lucky you 🌴</Body>
            </Card>
          )}

          {pending.length > 0 && (
            <View style={{ marginTop: 18, gap: 14 }}>
              {pending.map((a) => (
                <Card key={a.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Body style={{ fontSize: 36 }}>{iconForTask(a.task)}</Body>
                    <View style={{ marginLeft: 14, flex: 1 }}>
                      <H2>{a.task}</H2>
                      {!!a.is_penalty_task && (
                        <Pill label="🚨 Penalty task" color={theme.colors.dangerSoft} fg={theme.colors.danger}
                              style={{ alignSelf: 'flex-start', marginTop: 6 }} />
                      )}
                    </View>
                  </View>
                  <Button
                    title="Mark as done — add photo"
                    onPress={() => pickAndUpload(a)}
                    loading={uploadingId === a.id}
                    style={{ marginTop: 16 }}
                    icon="📸"
                  />
                </Card>
              ))}
            </View>
          )}

          {finished.length > 0 && (
            <>
              <H3 style={{ marginTop: 28, marginBottom: 12 }}>History this cycle</H3>
              <View style={{ gap: 10 }}>
                {finished.map((a) => (
                  <Card key={a.id}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Body style={{ fontSize: 28 }}>{iconForTask(a.task)}</Body>
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <H3>{a.task}</H3>
                        <Caption style={{ marginTop: 4 }}>
                          {a.status === 'done' ? `Completed${a.completed_at ? ' • ' + formatDate(a.completed_at) : ''}` : statusLabel(a.status)}
                        </Caption>
                      </View>
                      {a.photo_url && (
                        <Image source={{ uri: a.photo_url }} style={styles.bigThumb} />
                      )}
                    </View>
                  </Card>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

function statusLabel(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function formatDate(s: string) {
  try { return new Date(s).toLocaleString(); } catch { return s; }
}

const styles = StyleSheet.create({
  bigThumb: { width: 56, height: 56, borderRadius: 10, marginLeft: 12 },
});
