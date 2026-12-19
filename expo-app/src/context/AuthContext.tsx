import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  loadApiBaseUrl,
  loadStoredTokens,
  loadThemePreference,
  loadVoiceLanguage,
  saveApiBaseUrl,
  saveStoredTokens,
  saveThemePreference,
  saveVoiceLanguage,
} from '../services/api';
import { getThemeColors, type ThemeColors } from '../theme';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  isLoading: boolean;
  apiBaseUrl: string;
  accessToken: string | null;
  theme: 'light' | 'dark';
  colors: ThemeColors;
  voiceLanguage: string;
  setTheme: (next: 'light' | 'dark') => Promise<void>;
  setVoiceLanguage: (lang: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateApiBaseUrl: (url: string) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const [voiceLanguage, setVoiceLangState] = useState<string>('auto');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [resolvedUrl, savedTheme, savedLang] = await Promise.all([
          loadApiBaseUrl(),
          loadThemePreference(),
          loadVoiceLanguage(),
        ]);
        if (active) {
          setApiBaseUrl(resolvedUrl);
          setThemeState(savedTheme);
          setVoiceLangState(savedLang);
        }

        const tokens = await loadStoredTokens();
        if (tokens?.accessToken) {
          if (active) setAccessToken(tokens.accessToken);
          const me = await apiRequest<User>('/auth/me');
          if (active) {
            setUser(me);
            if (me.preferredTheme === 'dark' || me.preferredTheme === 'light') {
              setThemeState(me.preferredTheme);
            }
          }
        }
      } catch {
        await saveStoredTokens(null);
        if (active) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const refreshUser = async () => {
    const tokens = await loadStoredTokens();
    setAccessToken(tokens?.accessToken || null);
    const me = await apiRequest<User>('/auth/me');
    setUser(me);
  };

  const signIn = async (email: string, password: string) => {
    const res = await apiRequest<{
      accessToken: string;
      refreshToken: string;
      user: User;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    });
    await saveStoredTokens({
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    if (res.user.preferredTheme === 'dark' || res.user.preferredTheme === 'light') {
      setThemeState(res.user.preferredTheme);
      await saveThemePreference(res.user.preferredTheme);
    }
  };

  const signUp = async (name: string, email: string, password: string) => {
    const res = await apiRequest<{
      accessToken: string;
      refreshToken: string;
      user: User;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(),
        email: email.trim(),
        password,
      }),
    });
    await saveStoredTokens({
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
  };

  const signOut = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error if token already expired
    }
    await saveStoredTokens(null);
    setAccessToken(null);
    setUser(null);
  };

  const updateApiBaseUrl = async (url: string) => {
    const next = await saveApiBaseUrl(url);
    setApiBaseUrl(next);
    return next;
  };

  const setTheme = async (next: 'light' | 'dark') => {
    setThemeState(next);
    await saveThemePreference(next);
  };

  const setVoiceLanguage = async (lang: string) => {
    setVoiceLangState(lang);
    await saveVoiceLanguage(lang);
  };

  const themeColors = useMemo(() => getThemeColors(theme), [theme]);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        isLoading,
        apiBaseUrl,
        accessToken,
        theme,
        colors: themeColors,
        voiceLanguage,
        setTheme,
        setVoiceLanguage,
        refreshUser,
        signIn,
        signUp,
        signOut,
        updateApiBaseUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
