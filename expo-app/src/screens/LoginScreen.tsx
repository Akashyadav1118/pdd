import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

type AuthMode = 'login' | 'register' | 'forgot';

export function LoginScreen() {
  const { signIn, signUp, apiBaseUrl, updateApiBaseUrl, colors } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('demo@voiceflow.ai');
  const [password, setPassword] = useState('DemoUser@123!');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [serverInput, setServerInput] = useState(apiBaseUrl);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [healthMessage, setHealthMessage] = useState<string | null>(null);

  useEffect(() => {
    if (apiBaseUrl) setServerInput(apiBaseUrl);
  }, [apiBaseUrl]);

  const handleSubmit = async () => {
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      if (serverInput.trim() && serverInput.trim() !== apiBaseUrl) {
        await updateApiBaseUrl(serverInput);
      }
      if (mode === 'register') {
        await signUp(name, email, password);
      } else if (mode === 'login') {
        await signIn(email, password);
      }
    } catch (err) {
      setError((err as Error).message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message?: string; resetToken?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        },
      );
      if (res.resetToken) {
        setResetToken(res.resetToken);
      }
      setInfoMessage(res.message || 'If your email exists, a reset token has been generated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message?: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken.trim(), newPassword }),
      });
      setInfoMessage(res.message || 'Password reset! You can now sign in.');
      setMode('login');
      setPassword(newPassword);
      setNewPassword('');
      setResetToken('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestServer = async () => {
    setHealthMessage('Checking connection...');
    setError(null);
    try {
      const saved = await updateApiBaseUrl(serverInput);
      const res = await fetch(`${saved}/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { database?: string };
      setHealthMessage(`Connected (DB: ${data.database || 'ok'})`);
    } catch (err) {
      setHealthMessage(null);
      setError(
        `Cannot reach ${serverInput}. Ensure backend is running on port 4000 and phone/PC share Wi-Fi. (${(err as Error).message})`,
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <View style={[styles.logoCircle, { backgroundColor: colors.primary }]}>
            <Ionicons name="mic" size={28} color="#fff" />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>VoiceFlow AI</Text>
          <Text style={[styles.subtitle, { color: colors.muted }]}>
            Smart Voice Assistant for Fast &amp; Structured Note-Taking
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.modeSwitch, { backgroundColor: colors.bg }]}>
            {(['login', 'register', 'forgot'] as AuthMode[]).map((m) => {
              const active = mode === m;
              const label = m === 'login' ? 'Sign In' : m === 'register' ? 'Register' : 'Reset';
              return (
                <Pressable
                  key={m}
                  style={[styles.modeTab, active && { backgroundColor: colors.card }]}
                  onPress={() => {
                    setMode(m);
                    setError(null);
                    setInfoMessage(null);
                  }}
                >
                  <Text
                    style={[
                      styles.modeText,
                      { color: active ? colors.primary : colors.muted },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {mode === 'register' && (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>Full Name</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                placeholder="Alex Morgan"
                placeholderTextColor={colors.muted}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.text }]}>Email</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              placeholder="demo@voiceflow.ai"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          {mode !== 'forgot' ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.text }]}>Password</Text>
              <TextInput
                style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                placeholder="••••••••"
                placeholderTextColor={colors.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>
          ) : (
            <>
              <Pressable
                style={[styles.demoBtn, { backgroundColor: colors.primarySoft }]}
                onPress={handleForgotPassword}
                disabled={submitting}
              >
                <Text style={[styles.demoBtnText, { color: colors.primary }]}>
                  Request Password Reset Token
                </Text>
              </Pressable>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Reset Token</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                  placeholder="Paste reset token..."
                  placeholderTextColor={colors.muted}
                  value={resetToken}
                  onChangeText={setResetToken}
                  autoCapitalize="none"
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>New Password</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
                  placeholder="Strong password (8+ chars)"
                  placeholderTextColor={colors.muted}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                />
              </View>
            </>
          )}

          {error && <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>}
          {infoMessage && <Text style={[styles.successText, { color: colors.success }]}>{infoMessage}</Text>}

          <Pressable
            style={[styles.primaryBtn, { backgroundColor: colors.primary }, submitting && styles.disabledBtn]}
            onPress={mode === 'forgot' ? handleResetPassword : handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'register'
                  ? 'Create Account'
                  : mode === 'forgot'
                    ? 'Confirm Password Reset'
                    : 'Sign In'}
              </Text>
            )}
          </Pressable>

          {mode === 'login' && (
            <View style={styles.demoRow}>
              <Pressable
                style={[styles.demoChip, { backgroundColor: colors.primarySoft }]}
                onPress={() => {
                  setEmail('demo@voiceflow.ai');
                  setPassword('DemoUser@123!');
                }}
              >
                <Text style={[styles.demoBtnText, { color: colors.primary }]}>Demo User</Text>
              </Pressable>
              <Pressable
                style={[styles.demoChip, { backgroundColor: colors.primarySoft }]}
                onPress={() => {
                  setEmail('premium@voiceflow.ai');
                  setPassword('DemoUser@123!');
                }}
              >
                <Text style={[styles.demoBtnText, { color: colors.primary }]}>Premium</Text>
              </Pressable>
              <Pressable
                style={[styles.demoChip, { backgroundColor: colors.primarySoft }]}
                onPress={() => {
                  setEmail('admin@voiceflow.ai');
                  setPassword('AdminUser@123!');
                }}
              >
                <Text style={[styles.demoBtnText, { color: colors.primary }]}>Admin</Text>
              </Pressable>
            </View>
          )}
        </View>

        <Pressable
          style={styles.serverToggle}
          onPress={() => setShowServerConfig((prev) => !prev)}
        >
          <Ionicons name="server-outline" size={16} color={colors.muted} />
          <Text style={[styles.serverToggleText, { color: colors.muted }]}>
            Backend API: {apiBaseUrl || 'loading...'}
          </Text>
          <Ionicons
            name={showServerConfig ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={colors.muted}
          />
        </Pressable>

        {showServerConfig && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>API Base URL</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.inputBg }]}
              value={serverInput}
              onChangeText={setServerInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="http://192.168.1.10:4000/api"
              placeholderTextColor={colors.muted}
            />
            <Pressable
              style={[styles.demoBtn, { backgroundColor: colors.primarySoft }]}
              onPress={handleTestServer}
            >
              <Text style={[styles.demoBtnText, { color: colors.primary }]}>
                Save &amp; Test Backend Connection
              </Text>
            </Pressable>
            {healthMessage && (
              <Text style={[styles.successText, { color: colors.success }]}>{healthMessage}</Text>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 },
  brand: { alignItems: 'center', marginBottom: 8 },
  logoCircle: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { fontSize: 14, textAlign: 'center', marginTop: 4 },
  card: { borderRadius: 16, padding: 18, borderWidth: 1, gap: 12 },
  modeSwitch: { flexDirection: 'row', borderRadius: 10, padding: 4 },
  modeTab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  modeText: { fontSize: 13, fontWeight: '600' },
  field: { gap: 5 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  primaryBtn: { borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  disabledBtn: { opacity: 0.7 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  demoRow: { flexDirection: 'row', gap: 8 },
  demoChip: { flex: 1, borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  demoBtn: { borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  demoBtnText: { fontSize: 12, fontWeight: '700' },
  errorText: { fontSize: 13 },
  successText: { fontSize: 13, fontWeight: '600' },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  serverToggleText: { fontSize: 12 },
});
