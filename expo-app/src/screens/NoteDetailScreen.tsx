import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type { ActionItem, Folder, Note } from '../types';

function NoteAudioAttachmentPlayer({
  audioId,
  originalName,
  apiBaseUrl,
  accessToken,
}: {
  audioId: string;
  originalName: string;
  apiBaseUrl: string;
  accessToken: string | null;
}) {
  const { colors } = useAuth();
  const source = accessToken
    ? {
        uri: `${apiBaseUrl}/voice/files/${audioId}/stream`,
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    : null;
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);

  const togglePlay = () => {
    if (status.playing) {
      player.pause();
    } else {
      if (status.duration > 0 && status.currentTime >= status.duration - 0.2) {
        player.seekTo(0);
      }
      player.play();
    }
  };

  return (
    <View style={[styles.audioAttachRow, { borderColor: colors.border, backgroundColor: colors.bg }]}>
      <Pressable
        style={[styles.playCircle, { backgroundColor: colors.primary }]}
        onPress={togglePlay}
      >
        <Ionicons name={status.playing ? 'pause' : 'play'} size={16} color="#fff" />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }} numberOfLines={1}>
          {originalName}
        </Text>
        <Text style={{ fontSize: 11, color: colors.muted }}>
          {status.playing ? 'Playing audio...' : 'Tap play to stream recording'}
        </Text>
      </View>
    </View>
  );
}

export function NoteDetailScreen({
  noteId,
  onBack,
  onOpenNote,
}: {
  noteId: string;
  onBack: () => void;
  onOpenNote: (nextId: string) => void;
}) {
  const { colors, user, apiBaseUrl, accessToken } = useAuth();
  const [note, setNote] = useState<Note | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [recommendations, setRecommendations] = useState<
    { id: string; title: string; category: string; similarityScore: number }[]
  >([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [folderId, setFolderId] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [content, setContent] = useState('');
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadNote = useCallback(async () => {
    try {
      setError(null);
      const [res, folderList, recs] = await Promise.all([
        apiRequest<Note>(`/notes/${noteId}`),
        apiRequest<Folder[]>('/folders').catch(() => [] as Folder[]),
        apiRequest<{ id: string; title: string; category: string; similarityScore: number }[]>(
          `/ai/notes/${noteId}/recommendations`,
        ).catch(() => []),
      ]);
      setNote(res);
      setTitle(res.title);
      setCategory(res.category);
      setFolderId(res.folderId || '');
      setTagsInput((res.tags || []).map((t) => t.name).join(', '));
      setContent(res.content);
      setFolders(folderList || []);
      setRecommendations(recs || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    setLoading(true);
    setShareLink(null);
    setBanner(null);
    loadNote();
    return () => {
      Speech.stop();
    };
  }, [loadNote]);

  const handleSave = async () => {
    setSaving(true);
    setBanner(null);
    setError(null);
    try {
      const updated = await apiRequest<Note>(`/notes/${noteId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          category,
          content,
          folderId: folderId || null,
          tags: tagsInput
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      setNote(updated);
      setBanner('Note changes saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAiAnalyze = async () => {
    setAnalyzing(true);
    setBanner(null);
    setError(null);
    try {
      await apiRequest(`/ai/notes/${noteId}/process`, { method: 'POST' });
      await loadNote();
      setBanner('AI analysis and summary updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleShareNote = async () => {
    setError(null);
    try {
      const data = await apiRequest<{ shareToken: string }>(`/notes/${noteId}/share`, {
        method: 'POST',
        body: JSON.stringify({ isPublicLink: true, permission: 'VIEW' }),
      });
      const webOrigin = apiBaseUrl.replace(/:4000\/api$/, ':3000').replace(/\/api$/, '');
      const url = `${webOrigin}/shared/${data.shareToken}`;
      setShareLink(url);
      await Share.share({ title: title || 'Shared VoiceFlow Note', message: url });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async () => {
    try {
      await apiRequest(`/notes/${noteId}`, { method: 'DELETE' });
      onBack();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleToggleActionItem = async (index: number) => {
    if (!note?.actionItems) return;
    const next = note.actionItems.map((item, i) =>
      i === index ? { ...item, completed: !item.completed } : item,
    );
    setNote({ ...note, actionItems: next });
    await apiRequest(`/notes/${noteId}`, {
      method: 'PATCH',
      body: JSON.stringify({ actionItems: next }),
    });
  };

  const handleSpeak = (text: string) => {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
      return;
    }
    if (!text.trim()) return;
    setSpeaking(true);
    Speech.speak(text, {
      rate: user?.preferredTtsSpeed || 1.0,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const handleShareExport = async (format: 'md' | 'txt' | 'json') => {
    try {
      const exported = await apiRequest<unknown>(`/notes/${noteId}/export?format=${format}`);
      const text = typeof exported === 'string' ? exported : JSON.stringify(exported, null, 2);
      await Share.share({
        title: title || 'VoiceFlow Note',
        message: text,
      });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!note) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <Text style={{ color: colors.danger, fontSize: 13 }}>{error || 'Note not found'}</Text>
        <Pressable style={[styles.backBtn, { backgroundColor: colors.primary }]} onPress={onBack}>
          <Text style={styles.backBtnText}>Back to Notes</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <Pressable style={styles.backRow} onPress={onBack}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>
        <View style={styles.topActions}>
          <Pressable
            style={[styles.smallBtn, { borderColor: colors.border }]}
            onPress={() => handleShareExport('txt')}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text }}>TXT</Text>
          </Pressable>
          <Pressable
            style={[styles.smallBtn, { borderColor: colors.border }]}
            onPress={() => handleShareExport('md')}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text }}>MD</Text>
          </Pressable>
          <Pressable
            style={[styles.smallBtn, { borderColor: colors.border }]}
            onPress={() => handleShareExport('json')}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text }}>JSON</Text>
          </Pressable>
          <Pressable style={styles.smallBtnIcon} onPress={handleDelete}>
            <Ionicons name="trash-outline" size={17} color={colors.danger} />
          </Pressable>
          <Pressable
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={styles.saveBtnText}>{saving ? '...' : 'Save'}</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {banner && (
          <Text style={[styles.banner, { backgroundColor: colors.successSoft, color: colors.success }]}>
            {banner}
          </Text>
        )}
        {shareLink && (
          <Pressable
            onPress={() => Share.share({ message: shareLink })}
            style={[styles.banner, { backgroundColor: colors.primarySoft }]}
          >
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
              Public Share Link (tap to share): {shareLink}
            </Text>
          </Pressable>
        )}
        {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TextInput
            style={[styles.titleInput, { color: colors.text, borderBottomColor: colors.border }]}
            value={title}
            onChangeText={setTitle}
            placeholder="Note title"
            placeholderTextColor={colors.muted}
          />
          <TextInput
            style={[styles.categoryInput, { color: colors.primary, borderBottomColor: colors.border }]}
            value={category}
            onChangeText={setCategory}
            placeholder="Category"
            placeholderTextColor={colors.muted}
          />
          <TextInput
            style={[styles.tagsInput, { color: colors.text, borderBottomColor: colors.border }]}
            value={tagsInput}
            onChangeText={setTagsInput}
            placeholder="Tags (comma-separated, e.g. meeting, roadmap)"
            placeholderTextColor={colors.muted}
          />
          {folders.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Pressable
                style={[
                  styles.folderChip,
                  {
                    backgroundColor: !folderId ? colors.primarySoft : colors.bg,
                    borderColor: !folderId ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setFolderId('')}
              >
                <Text style={{ fontSize: 11, color: !folderId ? colors.primary : colors.muted }}>
                  No Folder
                </Text>
              </Pressable>
              {folders.map((f) => {
                const active = folderId === f.id;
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
                    onPress={() => setFolderId(f.id)}
                  >
                    <Text style={{ fontSize: 11, color: active ? colors.primary : colors.text }}>
                      {f.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          <TextInput
            style={[styles.bodyInput, { color: colors.text }]}
            value={content}
            onChangeText={setContent}
            multiline
            placeholder="Note text..."
            placeholderTextColor={colors.muted}
          />
        </View>

        <View style={styles.toolsRow}>
          <Pressable
            style={[styles.toolBtn, { backgroundColor: colors.primarySoft }]}
            onPress={handleAiAnalyze}
            disabled={analyzing}
          >
            <Ionicons name="sparkles" size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
              {analyzing ? 'Analyzing...' : 'AI Analyze'}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.toolBtn, { backgroundColor: colors.primarySoft }]}
            onPress={() => handleSpeak(content)}
          >
            <Ionicons
              name={speaking ? 'stop-circle' : 'volume-high'}
              size={15}
              color={colors.primary}
            />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
              {speaking ? 'Stop' : 'Read Note'}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.toolBtn, { backgroundColor: colors.primarySoft }]}
            onPress={() => handleSpeak(note.shortSummary || content)}
          >
            <Ionicons name="reader-outline" size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
              Read Summary
            </Text>
          </Pressable>
          <Pressable
            style={[styles.toolBtn, { backgroundColor: colors.primarySoft }]}
            onPress={handleShareNote}
          >
            <Ionicons name="share-social-outline" size={15} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Share</Text>
          </Pressable>
        </View>

        {/* Attached Audio Recordings */}
        {note.audioFiles && note.audioFiles.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Attached Audio Recording</Text>
            {note.audioFiles.map((af) => (
              <NoteAudioAttachmentPlayer
                key={af.id}
                audioId={af.id}
                originalName={af.originalName}
                apiBaseUrl={apiBaseUrl}
                accessToken={accessToken}
              />
            ))}
          </View>
        )}

        {(note.shortSummary || note.detailedSummary) && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Summary</Text>
            {note.shortSummary && (
              <Text style={[styles.summaryText, { color: colors.text }]}>{note.shortSummary}</Text>
            )}
            {note.detailedSummary && (
              <Text style={[styles.detailSummary, { color: colors.muted }]}>
                {note.detailedSummary}
              </Text>
            )}
          </View>
        )}

        {Array.isArray(note.keyPoints) && note.keyPoints.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Key Points</Text>
            {note.keyPoints.map((kp, idx) => (
              <Text key={`${kp}-${idx}`} style={[styles.bulletItem, { color: colors.text }]}>
                • {kp}
              </Text>
            ))}
          </View>
        )}

        {Array.isArray(note.actionItems) && note.actionItems.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Action Items</Text>
            {note.actionItems.map((item: ActionItem, idx: number) => (
              <Pressable
                key={`${item.text}-${idx}`}
                style={styles.actionRow}
                onPress={() => handleToggleActionItem(idx)}
              >
                <Ionicons
                  name={item.completed ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={item.completed ? colors.success : colors.muted}
                />
                <Text
                  style={[
                    styles.actionText,
                    { color: colors.text },
                    item.completed && [styles.actionDone, { color: colors.muted }],
                  ]}
                >
                  {item.text}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* Recommended Related Notes */}
        {recommendations.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Recommended Related Notes
            </Text>
            {recommendations.map((rec) => (
              <Pressable
                key={rec.id}
                style={[styles.recRow, { borderColor: colors.border }]}
                onPress={() => onOpenNote(rec.id)}
              >
                <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: colors.text }} numberOfLines={1}>
                  {rec.title}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                  {Math.round(rec.similarityScore * 100)}%
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 12 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  backText: { fontSize: 15, fontWeight: '600' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  smallBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  smallBtnIcon: { padding: 6 },
  saveBtn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  saveBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 10 },
  titleInput: { fontSize: 18, fontWeight: '800', borderBottomWidth: 1, paddingBottom: 8 },
  categoryInput: { fontSize: 13, fontWeight: '600', borderBottomWidth: 1, paddingBottom: 6 },
  tagsInput: { fontSize: 12, borderBottomWidth: 1, paddingBottom: 6 },
  folderChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  bodyInput: { fontSize: 15, minHeight: 140, textAlignVertical: 'top', lineHeight: 22 },
  toolsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  audioAttachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  playCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  summaryText: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  detailSummary: { fontSize: 13, lineHeight: 19 },
  bulletItem: { fontSize: 14, lineHeight: 20 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  actionText: { flex: 1, fontSize: 14 },
  actionDone: { textDecorationLine: 'line-through' },
  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  banner: { padding: 10, borderRadius: 10, fontSize: 13, fontWeight: '600' },
  backBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  backBtnText: { color: '#fff', fontWeight: '700' },
});
