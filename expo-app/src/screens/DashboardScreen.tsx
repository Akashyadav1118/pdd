import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { apiRequest, formatBytes } from '../services/api';
import type { DashboardData, Note, Reminder } from '../types';

export type MainTab = 'home' | 'notes' | 'record' | 'search' | 'hub';
export type HubSection = 'menu' | 'reminders' | 'notifications' | 'folders' | 'tags' | 'settings' | 'admin';

interface DashboardScreenProps {
  onOpenNote: (noteId: string) => void;
  onNavigateTab: (tab: MainTab, hubSection?: HubSection) => void;
}

export function DashboardScreen({ onOpenNote, onNavigateTab }: DashboardScreenProps) {
  const { user, colors } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<DashboardData>('/users/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const overview = data?.overview;
  const maxWeekly = Math.max(
    1,
    ...(data?.weeklyActivity || []).map((w) => w.notes + w.recordings),
  );
  const maxCat = Math.max(
    1,
    ...(data?.categoryAnalytics || []).map((c) => c.count),
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadDashboard();
          }}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.greeting, { color: colors.text }]}>
            Welcome back, {user?.name || 'Creator'}
          </Text>
          <Text style={[styles.subtext, { color: colors.muted }]}>
            Voice capture, AI note intelligence &amp; reminders
          </Text>
        </View>
        <View style={styles.headerIcons}>
          <Pressable
            style={[styles.iconCircle, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => onNavigateTab('hub', 'notifications')}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
            {(overview?.unreadNotifications ?? 0) > 0 && (
              <View style={[styles.unreadBadge, { backgroundColor: colors.danger }]}>
                <Text style={styles.unreadBadgeText}>
                  {overview?.unreadNotifications}
                </Text>
              </View>
            )}
          </Pressable>
          <Pressable
            style={[styles.iconCircle, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => onNavigateTab('hub', 'settings')}
          >
            <Ionicons name="settings-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsRow}>
        <Pressable
          style={[styles.actionPrimary, { backgroundColor: colors.primary }]}
          onPress={() => onNavigateTab('record')}
        >
          <Ionicons name="mic" size={18} color="#fff" />
          <Text style={styles.actionPrimaryText}>Record</Text>
        </Pressable>
        <Pressable
          style={[styles.actionSecondary, { backgroundColor: colors.primarySoft }]}
          onPress={() => onNavigateTab('notes')}
        >
          <Ionicons name="document-text-outline" size={18} color={colors.primary} />
          <Text style={[styles.actionSecondaryText, { color: colors.primary }]}>Notes</Text>
        </Pressable>
        <Pressable
          style={[styles.actionSecondary, { backgroundColor: colors.primarySoft }]}
          onPress={() => onNavigateTab('search')}
        >
          <Ionicons name="search" size={18} color={colors.primary} />
          <Text style={[styles.actionSecondaryText, { color: colors.primary }]}>AI Search</Text>
        </Pressable>
        <Pressable
          style={[styles.actionSecondary, { backgroundColor: colors.primarySoft }]}
          onPress={() => onNavigateTab('hub', 'folders')}
        >
          <Ionicons name="folder-outline" size={18} color={colors.primary} />
          <Text style={[styles.actionSecondaryText, { color: colors.primary }]}>Folders</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 30 }} />
      ) : error ? (
        <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
          <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
        </View>
      ) : (
        <>
          {/* 4 Web-Parity KPI Cards */}
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiValue, { color: colors.text }]}>
                {overview?.totalNotes ?? 0}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Total Notes</Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {overview?.voiceNotesCount ?? 0} from voice
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiValue, { color: colors.text }]}>
                {overview?.notesToday ?? 0}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Notes Today</Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {overview?.recordingMinutesLast7Days ?? 0}m recorded (7d)
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiValue, { color: colors.text }]}>
                {(overview?.aiTokensUsed ?? 0).toLocaleString()}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>AI Tokens Used</Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                STT + GPT + Embeddings
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiValue, { color: colors.text }]}>
                {formatBytes(overview?.storageUsedBytes ?? 0)}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Audio Storage</Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                of {formatBytes(overview?.storageQuotaBytes ?? 1073741824)}
              </Text>
            </View>
          </View>

          {/* Weekly Activity Bar Chart */}
          {(data?.weeklyActivity?.length || 0) > 0 && (
            <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Weekly Activity</Text>
              <Text style={[styles.panelSub, { color: colors.muted }]}>
                Notes &amp; voice recordings over the last 7 days
              </Text>
              <View style={styles.chartBars}>
                {(data?.weeklyActivity || []).map((item) => {
                  const total = item.notes + item.recordings;
                  const pct = Math.max(8, Math.round((total / maxWeekly) * 100));
                  return (
                    <View key={item.date} style={styles.barCol}>
                      <Text style={[styles.barValue, { color: colors.muted }]}>{total}</Text>
                      <View style={[styles.barTrack, { backgroundColor: colors.bg }]}>
                        <View
                          style={[
                            styles.barFill,
                            { height: `${pct}%`, backgroundColor: colors.primary },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barDate, { color: colors.muted }]}>
                        {String(item.date).slice(5)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Category Breakdown */}
          {(data?.categoryAnalytics?.length || 0) > 0 && (
            <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Category Breakdown</Text>
              <View style={{ gap: 8, marginTop: 4 }}>
                {(data?.categoryAnalytics || []).map((cat) => (
                  <View key={cat.category} style={{ gap: 3 }}>
                    <View style={styles.catHeader}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }}>
                        {cat.category}
                      </Text>
                      <Text style={{ fontSize: 12, color: colors.muted }}>{cat.count}</Text>
                    </View>
                    <View style={[styles.catTrack, { backgroundColor: colors.bg }]}>
                      <View
                        style={[
                          styles.catFill,
                          {
                            width: `${Math.max(10, Math.round((cat.count / maxCat) * 100))}%`,
                            backgroundColor: colors.primary,
                          },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Upcoming Reminders */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Reminders</Text>
            <Pressable onPress={() => onNavigateTab('hub', 'reminders')}>
              <Text style={[styles.linkText, { color: colors.primary }]}>Manage</Text>
            </Pressable>
          </View>
          {(data?.upcomingReminders || []).length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                No pending reminders.
              </Text>
            </View>
          ) : (
            (data?.upcomingReminders || []).slice(0, 4).map((rem: Reminder) => (
              <Pressable
                key={rem.id}
                style={[styles.noteCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => onNavigateTab('hub', 'reminders')}
              >
                <View style={styles.noteTop}>
                  <Text style={[styles.noteTitle, { color: colors.text }]} numberOfLines={1}>
                    {rem.title}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
                    <Text style={[styles.badgeText, { color: colors.warning }]}>{rem.frequency}</Text>
                  </View>
                </View>
                <Text style={[styles.noteMeta, { color: colors.muted }]}>
                  Due: {new Date(rem.dueAt).toLocaleString()}
                </Text>
              </Pressable>
            ))
          )}

          {/* Recent Notes */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Notes</Text>
            <Pressable onPress={() => onNavigateTab('notes')}>
              <Text style={[styles.linkText, { color: colors.primary }]}>See all</Text>
            </Pressable>
          </View>

          {(data?.recentNotes || []).length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                No notes yet. Tap Record or Notes to create one.
              </Text>
            </View>
          ) : (
            (data?.recentNotes || []).slice(0, 6).map((note: Note) => (
              <Pressable
                key={note.id}
                style={[styles.noteCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => onOpenNote(note.id)}
              >
                <View style={styles.noteTop}>
                  <Text style={[styles.noteTitle, { color: colors.text }]} numberOfLines={1}>
                    {note.title}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.badgeText, { color: colors.primary }]}>{note.category}</Text>
                  </View>
                </View>
                <Text style={[styles.notePreview, { color: colors.muted }]} numberOfLines={2}>
                  {note.shortSummary || note.content}
                </Text>
                <Text style={[styles.noteMeta, { color: colors.muted }]}>
                  {note.sourceType} · {note.wordCount} words
                </Text>
              </Pressable>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  greeting: { fontSize: 21, fontWeight: '800' },
  subtext: { fontSize: 13 },
  headerIcons: { flexDirection: 'row', gap: 8 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionPrimary: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 12,
  },
  actionPrimaryText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  actionSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
  },
  actionSecondaryText: { fontWeight: '700', fontSize: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48%', borderRadius: 14, padding: 13, borderWidth: 1 },
  kpiValue: { fontSize: 21, fontWeight: '800' },
  kpiLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  kpiSub: { fontSize: 11, marginTop: 2 },
  panel: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 6 },
  panelSub: { fontSize: 12 },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 8, marginTop: 8 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 4 },
  barValue: { fontSize: 10, fontWeight: '600' },
  barTrack: { width: '75%', flex: 1, borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 6 },
  barDate: { fontSize: 10 },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  catTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  catFill: { height: '100%', borderRadius: 4 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  linkText: { fontSize: 13, fontWeight: '600' },
  noteCard: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 6 },
  noteTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  noteTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  notePreview: { fontSize: 13, lineHeight: 18 },
  noteMeta: { fontSize: 11 },
  emptyCard: { borderRadius: 14, padding: 18, borderWidth: 1 },
  emptyText: { textAlign: 'center', fontSize: 13 },
  errorBox: { borderRadius: 12, padding: 14 },
});
