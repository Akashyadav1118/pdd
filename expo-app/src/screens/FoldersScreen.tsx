import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type { Folder } from '../types';

const SWATCHES = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6'];

export function FoldersScreen({ onBack }: { onBack?: () => void }) {
  const { colors } = useAuth();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState(SWATCHES[0]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFolders = useCallback(async () => {
    try {
      setError(null);
      const list = await apiRequest<Folder[]>('/folders');
      setFolders(list || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setError(null);
    try {
      await apiRequest('/folders', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), color }),
      });
      setName('');
      loadFolders();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/folders/${id}`, { method: 'DELETE' });
      loadFolders();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadFolders();
          }}
        />
      }
    >
      <View style={styles.headerRow}>
        {onBack && (
          <Pressable onPress={onBack} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </Pressable>
        )}
        <Text style={[styles.heading, { color: colors.text }]}>Folders</Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          placeholder="New folder name..."
          placeholderTextColor={colors.muted}
          value={name}
          onChangeText={setName}
        />
        <View style={styles.swatchRow}>
          {SWATCHES.map((sw) => (
            <Pressable
              key={sw}
              onPress={() => setColor(sw)}
              style={[
                styles.swatch,
                { backgroundColor: sw },
                color === sw && { borderWidth: 3, borderColor: colors.text },
              ]}
            />
          ))}
        </View>
        <Pressable style={[styles.createBtn, { backgroundColor: colors.primary }]} onPress={handleCreate}>
          <Ionicons name="folder-open-outline" size={16} color="#fff" />
          <Text style={styles.createBtnText}>Create Folder</Text>
        </Pressable>
        {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
      ) : folders.length === 0 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>No folders created yet.</Text>
        </View>
      ) : (
        folders.map((folder) => (
          <View
            key={folder.id}
            style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.colorDot, { backgroundColor: folder.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, { color: colors.text }]}>{folder.name}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                {folder._count?.notes ?? 0} notes
              </Text>
            </View>
            <Pressable onPress={() => handleDelete(folder.id)} style={{ padding: 6 }}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 4 },
  heading: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 10 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  swatchRow: { flexDirection: 'row', gap: 10 },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  createBtnText: { color: '#fff', fontWeight: '700' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  colorDot: { width: 14, height: 14, borderRadius: 7 },
  itemName: { fontSize: 15, fontWeight: '700' },
});
