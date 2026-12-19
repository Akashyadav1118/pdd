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
import type { NotificationItem } from '../types';

export function NotificationsScreen({ onBack }: { onBack?: () => void }) {
  const { colors } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications',
      );
      setItems(res.items || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    loadNotifications();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/notifications/${id}`, { method: 'DELETE' });
    loadNotifications();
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
            loadNotifications();
          }}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {onBack && (
            <Pressable onPress={onBack} style={{ padding: 4 }}>
              <Ionicons name="arrow-back" size={20} color={colors.text} />
            </Pressable>
          )}
          <Text style={[styles.heading, { color: colors.text }]}>Notifications</Text>
        </View>
        <Pressable
          style={[styles.markAllBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
          onPress={handleMarkAllRead}
        >
          <Ionicons name="checkmark-done" size={16} color={colors.primary} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>Mark All Read</Text>
        </Pressable>
      </View>

      {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 24 }} />
      ) : items.length === 0 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>You are all caught up.</Text>
        </View>
      ) : (
        items.map((n) => (
          <View
            key={n.id}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: n.isRead ? colors.border : colors.primary,
                opacity: n.isRead ? 0.78 : 1,
              },
            ]}
          >
            <View style={styles.topRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Ionicons name="notifications" size={16} color={colors.primary} />
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                  {n.title}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: colors.primary }}>{n.type}</Text>
              </View>
            </View>
            <Text style={{ fontSize: 13, color: colors.muted }}>{n.message}</Text>
            <View style={styles.actionsRow}>
              {!n.isRead && (
                <Pressable onPress={() => handleMarkRead(n.id)}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
                    Mark read
                  </Text>
                </Pressable>
              )}
              <Pressable onPress={() => handleDelete(n.id)} style={{ marginLeft: 'auto' }}>
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22, fontWeight: '800' },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 6 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 14, fontWeight: '700', flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
});
