import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type { Folder, Note } from '../types';

type SearchMode = 'hybrid' | 'keyword' | 'semantic' | 'natural';

export function SearchScreen({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const { colors } = useAuth();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('hybrid');
  const [category, setCategory] = useState('');
  const [folderId, setFolderId] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [results, setResults] = useState<Note[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Folder[]>('/folders')
      .then((list) => setFolders(list || []))
      .catch(() => {});
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ mode });
      if (query.trim()) params.set('q', query.trim());
      if (category.trim()) params.set('category', category.trim());
      if (folderId) params.set('folderId', folderId);
      if (onlyFavorites) params.set('isFavorite', 'true');

      const res = await apiRequest<{ items?: Note[] } | Note[]>(`/search?${params.toString()}`);
      const list = Array.isArray(res) ? res : res.items || [];
      setResults(list);
      setSearched(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [mode, query, category, folderId, onlyFavorites]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: colors.text }]}>AI Semantic &amp; Keyword Search</Text>
        <View style={[styles.searchBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="Search notes, transcripts, or natural query..."
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={runSearch}
            returnKeyType="search"
          />
          <Pressable
            style={[styles.searchBtn, { backgroundColor: colors.primary }]}
            onPress={runSearch}
          >
            <Text style={styles.searchBtnText}>Go</Text>
          </Pressable>
        </View>

        <View style={styles.modeRow}>
          {(['hybrid', 'keyword', 'semantic', 'natural'] as SearchMode[]).map((m) => {
            const active = mode === m;
            return (
              <Pressable
                key={m}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setMode(m)}
              >
                <Text style={[styles.pillText, { color: active ? '#fff' : colors.muted }]}>{m}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.filtersRow}>
          <TextInput
            style={[
              styles.catInput,
              { backgroundColor: colors.card, borderColor: colors.border, color: colors.text },
            ]}
            placeholder="Category filter..."
            placeholderTextColor={colors.muted}
            value={category}
            onChangeText={setCategory}
          />
          <Pressable
            style={[
              styles.pill,
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: onlyFavorites ? colors.primarySoft : colors.card,
                borderColor: onlyFavorites ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setOnlyFavorites((prev) => !prev)}
          >
            <Ionicons
              name={onlyFavorites ? 'star' : 'star-outline'}
              size={14}
              color={onlyFavorites ? colors.warning : colors.muted}
            />
            <Text style={{ fontSize: 12, fontWeight: '600', color: onlyFavorites ? colors.primary : colors.muted }}>
              Favorites
            </Text>
          </Pressable>
        </View>

        {folders.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Pressable
              style={[
                styles.pill,
                {
                  backgroundColor: !folderId ? colors.primarySoft : colors.card,
                  borderColor: !folderId ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setFolderId('')}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: !folderId ? colors.primary : colors.muted }}>
                All Folders
              </Text>
            </Pressable>
            {folders.map((f) => {
              const active = folderId === f.id;
              return (
                <Pressable
                  key={f.id}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.card,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setFolderId(f.id)}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: active ? colors.primary : colors.text }}>
                    {f.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      {error && <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 32 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {searched && results.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.muted }]}>No matching notes found.</Text>
          ) : (
            results.map((note) => (
              <Pressable
                key={note.id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => onOpenNote(note.id)}
              >
                <View style={styles.cardTop}>
                  <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                    {note.title}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {note.relevanceScore !== undefined && (
                      <View style={[styles.scoreBadge, { backgroundColor: colors.primarySoft }]}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: colors.primary }}>
                          {(note.relevanceScore * 100).toFixed(0)}%
                        </Text>
                      </View>
                    )}
                    <Text style={[styles.category, { color: colors.primary }]}>{note.category}</Text>
                  </View>
                </View>
                <Text style={[styles.preview, { color: colors.muted }]} numberOfLines={2}>
                  {note.shortSummary || note.content}
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: 16, gap: 10 },
  heading: { fontSize: 20, fontWeight: '800' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 5,
    gap: 8,
  },
  input: { flex: 1, fontSize: 14, paddingVertical: 6 },
  searchBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  searchBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filtersRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  catInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  pill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  pillText: { fontSize: 12, fontWeight: '600' },
  list: { paddingHorizontal: 16, gap: 10, paddingBottom: 32 },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '700' },
  scoreBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  category: { fontSize: 11, fontWeight: '700' },
  preview: { fontSize: 13 },
  emptyText: { textAlign: 'center', marginTop: 24 },
  errorText: { paddingHorizontal: 16 },
});
