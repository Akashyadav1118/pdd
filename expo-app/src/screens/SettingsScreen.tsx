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
import { VOICE_LANGUAGES } from '../theme';
import type { User } from '../types';

const TTS_VOICES: NonNullable<User['preferredTtsVoice']>[] = [
  'alloy',
  'echo',
  'fable',
  'onyx',
  'nova',
  'shimmer',
];

export function SettingsScreen({ onBack }: { onBack?: () => void }) {
  const {
    user,
    setUser,
    theme,
    setTheme,
    colors,
    voiceLanguage,
    setVoiceLanguage,
    apiBaseUrl,
    updateApiBaseUrl,
    signOut,
  } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [ttsVoice, setTtsVoice] = useState<NonNullable<User['preferredTtsVoice']>>(
    user?.preferredTtsVoice || 'alloy',
  );
  const [ttsSpeed, setTtsSpeed] = useState(String(user?.preferredTtsSpeed || 1.0));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);

  const [sessions, setSessions] = useState<
    { id: string; userAgent?: string; ipAddress?: string; createdAt: string }[]
  >([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [serverInput, setServerInput] = useState(apiBaseUrl);
  const [healthMsg, setHealthMsg] = useState<string | null>(null);

  const loadSettingsData = useCallback(async () => {
    try {
      const [profile, sessionList] = await Promise.all([
        apiRequest<User>('/users/profile'),
        apiRequest<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string }[]>(
          '/auth/sessions',
        ),
      ]);
      if (profile) {
        setName(profile.name);
        if (profile.preferredTtsVoice) setTtsVoice(profile.preferredTtsVoice);
        if (profile.preferredTtsSpeed) setTtsSpeed(String(profile.preferredTtsSpeed));
      }
      setSessions(sessionList || []);
    } catch {
      // ignore
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const handleSavePreferences = async () => {
    setSaving(true);
    setSavedMsg(null);
    try {
      const speedNum = Math.min(2.0, Math.max(0.5, Number(ttsSpeed) || 1.0));
      const updated = await apiRequest<User>('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          preferredTheme: theme,
          preferredTtsVoice: ttsVoice,
          preferredTtsSpeed: speedNum,
        }),
      });
      setUser((prev) => (prev ? { ...prev, ...updated } : updated));
      setSavedMsg('Preferences saved.');
    } catch (err) {
      setSavedMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordMsg(null);
    setPasswordErr(null);
    try {
      const res = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPasswordMsg(res.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPasswordErr((err as Error).message);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    await apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
    loadSettingsData();
  };

  const handleTestApi = async () => {
    setHealthMsg('Checking...');
    try {
      const nextUrl = await updateApiBaseUrl(serverInput);
      const res = await fetch(`${nextUrl}/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { database?: string };
      setHealthMsg(`Connected (DB: ${data.database || 'ok'})`);
    } catch (err) {
      setHealthMsg(`Failed: ${(err as Error).message}`);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerRow}>
        {onBack && (
          <Pressable onPress={onBack} style={{ padding: 4 }}>
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </Pressable>
        )}
        <Text style={[styles.heading, { color: colors.text }]}>Profile &amp; Settings</Text>
      </View>

      {/* Personal Preferences */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Personal Preferences</Text>
        <Text style={[styles.label, { color: colors.muted }]}>Full Name</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          value={name}
          onChangeText={setName}
        />

        <Text style={[styles.label, { color: colors.muted }]}>Theme Mode</Text>
        <View style={styles.row}>
          <Pressable
            style={[
              styles.choiceBtn,
              {
                backgroundColor: theme === 'light' ? colors.primary : colors.bg,
                borderColor: theme === 'light' ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setTheme('light')}
          >
            <Ionicons name="sunny-outline" size={16} color={theme === 'light' ? '#fff' : colors.text} />
            <Text style={{ color: theme === 'light' ? '#fff' : colors.text, fontWeight: '700', fontSize: 13 }}>
              Light
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.choiceBtn,
              {
                backgroundColor: theme === 'dark' ? colors.primary : colors.bg,
                borderColor: theme === 'dark' ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setTheme('dark')}
          >
            <Ionicons name="moon-outline" size={16} color={theme === 'dark' ? '#fff' : colors.text} />
            <Text style={{ color: theme === 'dark' ? '#fff' : colors.text, fontWeight: '700', fontSize: 13 }}>
              Dark
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.label, { color: colors.muted }]}>Voice Language</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {VOICE_LANGUAGES.map((vl) => {
            const active = voiceLanguage === vl.code;
            return (
              <Pressable
                key={vl.code}
                onPress={() => setVoiceLanguage(vl.code)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : colors.bg,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#fff' : colors.text }}>
                  {vl.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={[styles.label, { color: colors.muted }]}>TTS Voice</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {TTS_VOICES.map((v) => {
            const active = ttsVoice === v;
            return (
              <Pressable
                key={v}
                onPress={() => setTtsVoice(v)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : colors.bg,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#fff' : colors.text }}>
                  {v}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={[styles.label, { color: colors.muted }]}>Playback Speed (0.5 - 2.0)</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          value={ttsSpeed}
          onChangeText={setTtsSpeed}
          keyboardType="decimal-pad"
        />

        {savedMsg && <Text style={{ color: colors.success, fontSize: 13, fontWeight: '600' }}>{savedMsg}</Text>}
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          onPress={handleSavePreferences}
          disabled={saving}
        >
          <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save Preferences'}</Text>
        </Pressable>
      </View>

      {/* Change Password */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Change Password</Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          placeholder="Current password"
          placeholderTextColor={colors.muted}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          placeholder="New strong password (8+ chars)"
          placeholderTextColor={colors.muted}
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
        />
        {passwordMsg && <Text style={{ color: colors.success, fontSize: 13 }}>{passwordMsg}</Text>}
        {passwordErr && <Text style={{ color: colors.danger, fontSize: 13 }}>{passwordErr}</Text>}
        <Pressable
          style={[styles.outlineBtn, { borderColor: colors.border }]}
          onPress={handleChangePassword}
        >
          <Text style={{ color: colors.text, fontWeight: '700' }}>Update Password</Text>
        </Pressable>
      </View>

      {/* Active Sessions */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Active Sessions</Text>
        {loadingSessions ? (
          <ActivityIndicator color={colors.primary} />
        ) : sessions.length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 12 }}>No active sessions listed.</Text>
        ) : (
          sessions.map((s) => (
            <View key={s.id} style={[styles.sessionRow, { borderTopColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }} numberOfLines={1}>
                  {s.userAgent || 'Mobile / Web Client'}
                </Text>
                <Text style={{ fontSize: 11, color: colors.muted }}>
                  {s.ipAddress || 'local'} · {new Date(s.createdAt).toLocaleDateString()}
                </Text>
              </View>
              <Pressable onPress={() => handleRevokeSession(s.id)}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.danger }}>Revoke</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* Backend API & Account */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Account &amp; Backend Server</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>
          {user?.name} ({user?.email}) · Role: {user?.role}
        </Text>
        <TextInput
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
          value={serverInput}
          onChangeText={setServerInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={[styles.outlineBtn, { borderColor: colors.border }]} onPress={handleTestApi}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Save &amp; Test Backend</Text>
        </Pressable>
        {healthMsg && <Text style={{ fontSize: 12, color: colors.muted }}>{healthMsg}</Text>}

        <Pressable style={[styles.logoutBtn, { backgroundColor: colors.danger }]} onPress={signOut}>
          <Ionicons name="log-out-outline" size={18} color="#fff" />
          <Text style={styles.primaryBtnText}>Sign Out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { fontSize: 22, fontWeight: '800' },
  card: { borderRadius: 14, padding: 14, borderWidth: 1, gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  row: { flexDirection: 'row', gap: 8 },
  choiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  pill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  primaryBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  outlineBtn: { borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: 1 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 4,
  },
});
