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
import type { Tag } from '../types';

const SWATCHES = ['#8b5cf6', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];

export function TagsScreen({ onBack }: { onBack?: () => void }) {
  const { colors } = useAuth();
  const [tags, setTags] = useState<Tag[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState(SWATCHES[0]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTags = useCallback(async () => {
    try {
      setError(null);
      const list = await apiRequest<Tag[]>('/tags');
      setTags(list || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTags();
  }, [loadTags]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setError(null);
    try {
      await apiRequest('/tags', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), color }),
      });
      setName('');
      loadTags();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/tags/${id}`, { method: 'DELETE' });
      loadTags();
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
            loadTags();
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
        <Text style={[styles.heading, { color: colors.text }]}>Tags</Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          placeholder="Tag name (e.g. architecture)..."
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
          <Ionicons name="pricetag-outline" size={16} color="#fff" />
          <Text style={styles.createBtnText}>Add Tag</Text>
        </Pressable>
        {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
      ) : tags.length === 0 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>No tags created yet.</Text>
        </View>
      ) : (
        <View style={styles.tagsWrap}>
          {tags.map((tag) => (
            <View
              key={tag.id}
              style={[styles.tagPill, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.dot, { backgroundColor: tag.color }]} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>#{tag.name}</Text>
              <View style={[styles.countBadge, { backgroundColor: colors.primarySoft }]}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                  {tag._count?.notes ?? 0}
                </Text>
              </View>
              <Pressable onPress={() => handleDelete(tag.id)} style={{ padding: 2 }}>
                <Ionicons name="close-circle" size={18} color={colors.danger} />
              </Pressable>
            </View>
          ))}
        </View>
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
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  countBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
});
