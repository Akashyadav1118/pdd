import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type { Folder, Note } from '../types';

type TabMode = 'active' | 'favorites' | 'archived' | 'trash';

export function NotesScreen({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const { colors } = useAuth();
  const [tab, setTab] = useState<TabMode>('active');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [notes, setNotes] = useState<Note[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedFolder, setSelectedFolder] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('Work');
  const [newTags, setNewTags] = useState('');
  const [createFolderId, setCreateFolderId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFolders = useCallback(async () => {
    try {
      const list = await apiRequest<Folder[]>('/folders');
      setFolders(list || []);
    } catch {
      // ignore
    }
  }, []);

  const loadNotes = useCallback(async () => {
    try {
      setError(null);
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (selectedFolder) params.set('folderId', selectedFolder);
      if (tab === 'favorites') params.set('isFavorite', 'true');
      if (tab === 'archived') params.set('isArchived', 'true');
      if (tab === 'trash') params.set('includeDeleted', 'true');

      const res = await apiRequest<{
        items: Note[];
        meta?: { total: number; page: number; totalPages: number };
      }>(`/notes?${params.toString()}`);
      setNotes(res.items || []);
      setTotalPages(res.meta?.totalPages || 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, page, selectedFolder]);

  useEffect(() => {
    loadFolders();
  }, [loadFolders]);

  useEffect(() => {
    setLoading(true);
    loadNotes();
  }, [loadNotes]);

  const handleCreate = async () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          content: newContent.trim(),
          category: newCategory.trim() || 'General',
          folderId: createFolderId || selectedFolder || undefined,
          tags: newTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          autoAnalyze: true,
        }),
      });
      setNewTitle('');
      setNewContent('');
      setNewTags('');
      setShowCreate(false);
      loadNotes();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleFlag = async (note: Note, field: 'isPinned' | 'isFavorite' | 'isArchived') => {
    await apiRequest(`/notes/${note.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !note[field] }),
    });
    loadNotes();
  };

  const handleDuplicate = async (noteId: string) => {
    try {
      await apiRequest(`/notes/${noteId}/duplicate`, { method: 'POST' });
      loadNotes();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleExportMd = async (note: Note) => {
    try {
      const exported = await apiRequest<string>(`/notes/${note.id}/export?format=md`);
      await Share.share({ title: note.title, message: exported });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteOrRestore = async (note: Note) => {
    if (tab === 'trash') {
      await apiRequest(`/notes/${note.id}/restore`, { method: 'POST' });
    } else {
      await apiRequest(`/notes/${note.id}`, { method: 'DELETE' });
    }
    loadNotes();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.topBar}>
        <Text style={[styles.heading, { color: colors.text }]}>My Notes</Text>
        <Pressable
          style={[styles.createBtn, { backgroundColor: colors.primary }]}
          onPress={() => setShowCreate(true)}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.createBtnText}>New Note</Text>
        </Pressable>
      </View>

      <View style={styles.tabsRow}>
        {(['active', 'favorites', 'archived', 'trash'] as TabMode[]).map((item) => {
          const active = tab === item;
          return (
            <Pressable
              key={item}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? colors.primary : colors.card,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
              onPress={() => {
                setTab(item);
                setPage(1);
              }}
            >
              <Text style={[styles.tabText, { color: active ? '#fff' : colors.muted }]}>
                {item[0].toUpperCase() + item.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {folders.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.folderFilterRow}
        >
          <Pressable
            style={[
              styles.folderChip,
              {
                backgroundColor: !selectedFolder ? colors.primarySoft : colors.card,
                borderColor: !selectedFolder ? colors.primary : colors.border,
              },
            ]}
            onPress={() => {
              setSelectedFolder('');
              setPage(1);
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: !selectedFolder ? colors.primary : colors.muted }}>
              All Folders
            </Text>
          </Pressable>
          {folders.map((f) => {
            const active = selectedFolder === f.id;
            return (
              <Pressable
                key={f.id}
                style={[
                  styles.folderChip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => {
                  setSelectedFolder(f.id);
                  setPage(1);
                }}
              >
                <View style={[styles.dot, { backgroundColor: f.color }]} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: active ? colors.primary : colors.text }}>
                  {f.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {error && <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 32 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadNotes();
              }}
            />
          }
        >
          {notes.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={{ color: colors.muted, fontSize: 13 }}>No notes in {tab}.</Text>
            </View>
          ) : (
            notes.map((note) => (
              <View
                key={note.id}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Pressable onPress={() => onOpenNote(note.id)} style={{ gap: 6 }}>
                  <View style={styles.cardHeader}>
                    <Text style={[styles.noteTitle, { color: colors.text }]} numberOfLines={1}>
                      {note.title}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                      <Text style={[styles.badgeText, { color: colors.primary }]}>{note.category}</Text>
                    </View>
                  </View>
                  <Text style={[styles.noteContent, { color: colors.muted }]} numberOfLines={3}>
                    {note.shortSummary || note.content}
                  </Text>
                  {(note.folder || (note.tags && note.tags.length > 0)) && (
                    <View style={styles.metaTagsRow}>
                      {note.folder && (
                        <View style={[styles.tagChip, { borderColor: colors.border }]}>
                          <View style={[styles.dot, { backgroundColor: note.folder.color }]} />
                          <Text style={{ fontSize: 11, color: colors.muted }}>{note.folder.name}</Text>
                        </View>
                      )}
                      {note.tags?.map((t) => (
                        <View key={t.id} style={[styles.tagChip, { borderColor: colors.border }]}>
                          <Text style={{ fontSize: 11, color: colors.muted }}>#{t.name}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </Pressable>

                <View style={[styles.actions, { borderTopColor: colors.border }]}>
                  {tab !== 'trash' ? (
                    <>
                      <Pressable onPress={() => toggleFlag(note, 'isPinned')} style={styles.iconBtn}>
                        <Ionicons
                          name={note.isPinned ? 'pin' : 'pin-outline'}
                          size={18}
                          color={note.isPinned ? colors.primary : colors.muted}
                        />
                      </Pressable>
                      <Pressable onPress={() => toggleFlag(note, 'isFavorite')} style={styles.iconBtn}>
                        <Ionicons
                          name={note.isFavorite ? 'star' : 'star-outline'}
                          size={18}
                          color={note.isFavorite ? colors.warning : colors.muted}
                        />
                      </Pressable>
                      <Pressable onPress={() => toggleFlag(note, 'isArchived')} style={styles.iconBtn}>
                        <Ionicons
                          name="archive-outline"
                          size={18}
                          color={note.isArchived ? colors.primary : colors.muted}
                        />
                      </Pressable>
                      <Pressable onPress={() => handleDuplicate(note.id)} style={styles.iconBtn}>
                        <Ionicons name="copy-outline" size={17} color={colors.muted} />
                      </Pressable>
                      <Pressable onPress={() => handleExportMd(note)} style={styles.iconBtn}>
                        <Ionicons name="download-outline" size={17} color={colors.muted} />
                      </Pressable>
                      <Pressable onPress={() => handleDeleteOrRestore(note)} style={styles.iconBtn}>
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                      </Pressable>
                    </>
                  ) : (
                    <Pressable onPress={() => handleDeleteOrRestore(note)} style={styles.iconBtn}>
                      <Ionicons name="refresh-outline" size={18} color={colors.success} />
                    </Pressable>
                  )}
                  <Pressable onPress={() => onOpenNote(note.id)} style={styles.openLink}>
                    <Text style={[styles.openLinkText, { color: colors.primary }]}>Open</Text>
                    <Ionicons name="chevron-forward" size={15} color={colors.primary} />
                  </Pressable>
                </View>
              </View>
            ))
          )}

          {totalPages > 1 && (
            <View style={styles.paginationRow}>
              <Pressable
                style={[styles.pageBtn, { backgroundColor: colors.card, borderColor: colors.border }, page <= 1 && { opacity: 0.4 }]}
                disabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
              >
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 12 }}>Previous</Text>
              </Pressable>
              <Text style={{ color: colors.muted, fontSize: 12 }}>
                Page {page} of {totalPages}
              </Text>
              <Pressable
                style={[styles.pageBtn, { backgroundColor: colors.card, borderColor: colors.border }, page >= totalPages && { opacity: 0.4 }]}
                disabled={page >= totalPages}
                onPress={() => setPage((p) => p + 1)}
              >
                <Text style={{ color: colors.text, fontWeight: '600', fontSize: 12 }}>Next</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}

      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Create Structured Note</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                placeholder="Note title"
                placeholderTextColor={colors.muted}
                value={newTitle}
                onChangeText={setNewTitle}
              />
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                placeholder="Category (Work, Personal...)"
                placeholderTextColor={colors.muted}
                value={newCategory}
                onChangeText={setNewCategory}
              />
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                placeholder="Tags (comma-separated, e.g. sprint, roadmap)"
                placeholderTextColor={colors.muted}
                value={newTags}
                onChangeText={setNewTags}
              />
              {folders.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  <Pressable
                    style={[
                      styles.folderChip,
                      {
                        backgroundColor: !createFolderId ? colors.primarySoft : colors.bg,
                        borderColor: !createFolderId ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => setCreateFolderId('')}
                  >
                    <Text style={{ fontSize: 12, color: !createFolderId ? colors.primary : colors.muted }}>
                      No Folder
                    </Text>
                  </Pressable>
                  {folders.map((f) => {
                    const active = createFolderId === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        style={[
                          styles.folderChip,
                          {
                            backgroundColor: active ? colors.primarySoft : colors.bg,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => setCreateFolderId(f.id)}
                      >
                        <Text style={{ fontSize: 12, color: active ? colors.primary : colors.text }}>
                          {f.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
              <TextInput
                style={[styles.input, styles.textArea, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                placeholder="Write your note content..."
                placeholderTextColor={colors.muted}
                value={newContent}
                onChangeText={setNewContent}
                multiline
              />
              <View style={styles.modalBtns}>
                <Pressable
                  style={[styles.cancelBtn, { borderColor: colors.border }]}
                  onPress={() => setShowCreate(false)}
                >
                  <Text style={{ color: colors.muted, fontWeight: '600' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                  onPress={handleCreate}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save & AI Enrich'}</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  heading: { fontSize: 22, fontWeight: '800' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  tabsRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, marginBottom: 8 },
  tabPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  tabText: { fontSize: 12, fontWeight: '600' },
  folderFilterRow: { paddingHorizontal: 16, gap: 6, paddingBottom: 8 },
  folderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  list: { paddingHorizontal: 16, gap: 10, paddingBottom: 32 },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 10 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  noteTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  noteContent: { fontSize: 13, lineHeight: 18 },
  metaTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  actions: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingTop: 8, gap: 6 },
  iconBtn: { padding: 4 },
  openLink: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 2 },
  openLinkText: { fontSize: 13, fontWeight: '700' },
  emptyBox: { borderRadius: 14, padding: 24, alignItems: 'center', borderWidth: 1 },
  errorText: { paddingHorizontal: 16, marginBottom: 8 },
  paginationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingTop: 8 },
  pageBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', padding: 16 },
  modalCard: { borderRadius: 16, padding: 18, gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  saveBtnText: { color: '#fff', fontWeight: '700' },
});
