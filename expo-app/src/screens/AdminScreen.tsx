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
import { apiRequest } from '../services/api';

export function AdminScreen({ onBack }: { onBack?: () => void }) {
  const { user, colors } = useAuth();
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [modNotes, setModNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAdmin = useCallback(async () => {
    if (user?.role !== 'ADMIN') {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [ov, us, mn] = await Promise.all([
        apiRequest<any>('/admin/overview'),
        apiRequest<any[]>('/admin/users'),
        apiRequest<any[]>('/admin/moderation/notes'),
      ]);
      setOverview(ov);
      setUsers(us || []);
      setModNotes(mn || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.role]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const toggleUserStatus = async (id: string, currentStatus: string) => {
    await apiRequest(`/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }),
    });
    loadAdmin();
  };

  const toggleModeration = async (id: string, isModerated: boolean) => {
    await apiRequest(`/admin/moderation/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        isModerated: !isModerated,
        moderationReason: !isModerated ? 'Flagged by admin review' : null,
      }),
    });
    loadAdmin();
  };

  if (user?.role !== 'ADMIN') {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, padding: 20 }]}>
        <Text style={{ color: colors.danger, fontWeight: '700' }}>
          Access Denied: Administrator privileges are required.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadAdmin();
          }}
        />
      }
    >
      <View style={styles.headerRow}>
        {onBack && (
          <Pressable onPress={onBack} style={{ padding: 4 }}>
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </Pressable>
        )}
        <Text style={[styles.heading, { color: colors.text }]}>Admin Console</Text>
      </View>

      {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <>
          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiVal, { color: colors.text }]}>{overview?.metrics?.totalUsers ?? 0}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>Total Users</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiVal, { color: colors.text }]}>{overview?.metrics?.totalNotes ?? 0}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>Platform Notes</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {(overview?.metrics?.totalAiTokensUsed ?? 0).toLocaleString()}
              </Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>Global AI Tokens</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.kpiVal, { color: colors.success }]}>
                {overview?.systemHealth?.status?.toUpperCase() || 'OK'}
              </Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>System Health</Text>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>User Management</Text>
            {users.map((u) => (
              <View key={u.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{u.name}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>
                    {u.email} · {u.role} · {u.status}
                  </Text>
                </View>
                {u.role !== 'ADMIN' && (
                  <Pressable
                    style={[styles.smallBtn, { borderColor: colors.border }]}
                    onPress={() => toggleUserStatus(u.id, u.status)}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                      {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Content Moderation</Text>
            {modNotes.slice(0, 8).map((n) => (
              <View key={n.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.text }} numberOfLines={1}>
                    {n.title}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.muted }}>{n.user?.email}</Text>
                </View>
                <Pressable
                  style={[
                    styles.smallBtn,
                    {
                      borderColor: n.isModerated ? colors.danger : colors.border,
                      backgroundColor: n.isModerated ? colors.dangerSoft : 'transparent',
                    },
                  ]}
                  onPress={() => toggleModeration(n.id, n.isModerated)}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: n.isModerated ? colors.danger : colors.text }}>
                    {n.isModerated ? 'Flagged' : 'Flag'}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Audit Activity Logs</Text>
            {(overview?.recentLogs || []).slice(0, 8).map((log: any) => (
              <View key={log.id} style={[styles.rowItem, { borderTopColor: colors.border }]}>
                <Text style={{ flex: 1, fontSize: 12, color: colors.text }}>
                  {log.action} ({log.resource}) — {log.user?.email || 'system'}
                </Text>
                <Text style={{ fontSize: 11, color: colors.muted }}>
                  {new Date(log.createdAt).toLocaleTimeString()}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { fontSize: 22, fontWeight: '800' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48%', borderRadius: 14, padding: 13, borderWidth: 1 },
  kpiVal: { fontSize: 21, fontWeight: '800' },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: 1 },
  smallBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
});
