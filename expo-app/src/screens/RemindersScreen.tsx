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
import type { Reminder } from '../types';

const FREQUENCIES: Reminder['frequency'][] = ['ONCE', 'DAILY', 'WEEKLY', 'MONTHLY'];

function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function RemindersScreen({ onBack }: { onBack?: () => void }) {
  const { colors } = useAuth();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<Reminder['frequency']>('ONCE');
  const [dueText, setDueText] = useState(() =>
    formatLocalDateTimeInput(new Date(Date.now() + 3600_000)),
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReminders = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<Reminder[]>('/reminders');
      setReminders(res || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  const setPresetHours = (hours: number) => {
    setDueText(formatLocalDateTimeInput(new Date(Date.now() + hours * 3600_000)));
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    setError(null);
    const parsed = new Date(dueText.replace(' ', 'T'));
    if (Number.isNaN(parsed.getTime())) {
      setError('Invalid due date/time. Use YYYY-MM-DD HH:MM');
      return;
    }

    try {
      await apiRequest('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          dueAt: parsed.toISOString(),
          frequency,
          emailAlert: true,
          inAppAlert: true,
        }),
      });
      setTitle('');
      loadReminders();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleComplete = async (id: string) => {
    await apiRequest(`/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    loadReminders();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/reminders/${id}`, { method: 'DELETE' });
    loadReminders();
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
            loadReminders();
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
        <Text style={[styles.heading, { color: colors.text }]}>Reminders</Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Schedule Reminder</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          placeholder="Reminder title..."
          placeholderTextColor={colors.muted}
          value={title}
          onChangeText={setTitle}
        />

        <Text style={[styles.label, { color: colors.muted }]}>Due Date &amp; Time (YYYY-MM-DD HH:MM)</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          value={dueText}
          onChangeText={setDueText}
          placeholder="2026-12-12 09:00"
          placeholderTextColor={colors.muted}
        />

        <View style={styles.pillRow}>
          {[
            { label: '+1h', hours: 1 },
            { label: '+3h', hours: 3 },
            { label: '+24h', hours: 24 },
            { label: '+7d', hours: 24 * 7 },
          ].map((preset) => (
            <Pressable
              key={preset.label}
              style={[styles.pill, { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }]}
              onPress={() => setPresetHours(preset.hours)}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>{preset.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.muted }]}>Frequency</Text>
        <View style={styles.pillRow}>
          {FREQUENCIES.map((freq) => {
            const active = frequency === freq;
            return (
              <Pressable
                key={freq}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : colors.bg,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setFrequency(freq)}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#fff' : colors.muted }}>
                  {freq}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable style={[styles.addBtn, { backgroundColor: colors.primary }]} onPress={handleCreate}>
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Schedule Reminder</Text>
        </Pressable>
        {error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 20 }} />
      ) : reminders.length === 0 ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>No reminders scheduled.</Text>
        </View>
      ) : (
        reminders.map((rem) => (
          <View
            key={rem.id}
            style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.remTop}>
              <Text style={[styles.remTitle, { color: colors.text }]}>{rem.title}</Text>
              <Text
                style={[
                  styles.badge,
                  {
                    backgroundColor: rem.status === 'COMPLETED' ? colors.successSoft : colors.primarySoft,
                    color: rem.status === 'COMPLETED' ? colors.success : colors.primary,
                  },
                ]}
              >
                {rem.status}
              </Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              Due: {new Date(rem.dueAt).toLocaleString()} · {rem.frequency}
            </Text>
            <View style={styles.remActions}>
              {rem.status !== 'COMPLETED' && (
                <Pressable onPress={() => handleComplete(rem.id)} style={styles.actionLink}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={colors.success} />
                  <Text style={{ color: colors.success, fontWeight: '600', fontSize: 13 }}>
                    Complete
                  </Text>
                </Pressable>
              )}
              <Pressable onPress={() => handleDelete(rem.id)} style={styles.actionLink}>
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
                <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 13 }}>
                  Delete
                </Text>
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
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 4 },
  heading: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 9 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 2,
  },
  addBtnText: { color: '#fff', fontWeight: '700' },
  remTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  remTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  remActions: { flexDirection: 'row', gap: 16, marginTop: 4 },
  actionLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
