'use client';

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Moon, Save, Shield, Sun } from 'lucide-react';
import { useTranslation, VOICE_LANGUAGES } from '@/lib/i18n';
import { apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LanguageSwitcher } from '@/components/ui/language-switcher';
import type { User } from '@/types';

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { theme, setTheme, setUser, voiceLanguage, setVoiceLanguage } = useAuthStore();
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [ttsVoice, setTtsVoice] = useState('alloy');
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => apiRequest<User>('/users/profile'),
  });

  const { data: sessions } = useQuery({
    queryKey: ['sessions'],
    queryFn: () =>
      apiRequest<{ id: string; userAgent?: string; ipAddress?: string; createdAt: string }[]>(
        '/auth/sessions',
      ),
  });

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setTtsVoice(profile.preferredTtsVoice || 'alloy');
      setTtsSpeed(profile.preferredTtsSpeed || 1.0);
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiRequest<User>('/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          preferredTheme: theme,
          preferredTtsVoice: ttsVoice,
          preferredTtsSpeed: Number(ttsSpeed),
        }),
      }),
    onSuccess: (updated) => {
      setUser({ ...profile!, ...updated });
      setSavedMsg('Preferences saved.');
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: (res) => {
      setPasswordErr(null);
      setPasswordMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err: Error) => {
      setPasswordMsg(null);
      setPasswordErr(err.message);
    },
  });

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile & Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your profile, dark/light theme, neural TTS defaults, and active sessions.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Personal Preferences</CardTitle>
          <CardDescription>Customize appearance and Text-to-Speech narration</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="settings-name" className="text-sm font-medium">
              Full Name
            </label>
            <Input
              id="settings-name"
              data-testid="settings-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium text-sm">Theme Mode</p>
              <p className="text-xs text-muted-foreground">Switch between Light and Dark mode</p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={theme === 'light' ? 'default' : 'outline'}
                data-testid="settings-light-mode"
                onClick={() => setTheme('light')}
              >
                <Sun className="h-4 w-4" /> Light
              </Button>
              <Button
                type="button"
                size="sm"
                variant={theme === 'dark' ? 'default' : 'outline'}
                data-testid="settings-dark-mode"
                onClick={() => setTheme('dark')}
              >
                <Moon className="h-4 w-4" /> Dark
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">{t('appLanguage')}</label>
              <LanguageSwitcher />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="settings-voice-lang" className="text-sm font-medium">
                {t('voiceLanguage')}
              </label>
              <select
                id="settings-voice-lang"
                data-testid="settings-voice-language"
                value={voiceLanguage}
                onChange={(e) => setVoiceLanguage(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {VOICE_LANGUAGES.map((vl) => (
                  <option key={vl.code} value={vl.code}>
                    {vl.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="tts-voice" className="text-sm font-medium">
                TTS Voice
              </label>
              <select
                id="tts-voice"
                data-testid="settings-tts-voice"
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                {['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tts-speed" className="text-sm font-medium">
                Playback Speed ({ttsSpeed}x)
              </label>
              <Input
                id="tts-speed"
                type="number"
                step="0.1"
                min="0.5"
                max="2.0"
                data-testid="settings-tts-speed"
                value={ttsSpeed}
                onChange={(e) => setTtsSpeed(Number(e.target.value))}
              />
            </div>
          </div>

          {savedMsg && (
            <p className="text-sm text-emerald-600" data-testid="settings-saved-msg">
              {savedMsg}
            </p>
          )}

          <Button data-testid="btn-save-settings" onClick={() => updateMutation.mutate()}>
            <Save className="h-4 w-4" /> Save Preferences
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Change Password</CardTitle>
          <CardDescription>Update your account password securely</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            type="password"
            placeholder="Current password"
            data-testid="settings-current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            type="password"
            placeholder="New strong password (min 8 chars, upper/lower/number/symbol)"
            data-testid="settings-new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {passwordMsg && (
            <p className="text-sm text-emerald-600" data-testid="settings-password-success">
              {passwordMsg}
            </p>
          )}
          {passwordErr && (
            <p className="text-sm text-destructive" data-testid="settings-password-error">
              {passwordErr}
            </p>
          )}
          <Button
            variant="outline"
            data-testid="btn-change-password"
            disabled={!currentPassword || !newPassword || changePasswordMutation.isPending}
            onClick={() => changePasswordMutation.mutate()}
          >
            Update Password
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" /> Active Sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(sessions || []).map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium truncate">{s.userAgent || 'Web Client'}</p>
                <p className="text-xs text-muted-foreground">
                  IP: {s.ipAddress || 'unknown'} · Created {new Date(s.createdAt).toLocaleString()}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => revokeMutation.mutate(s.id)}>
                Revoke
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
