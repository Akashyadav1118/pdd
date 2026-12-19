import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const TOKEN_STORAGE_KEY = 'voiceflow_tokens';
const API_URL_STORAGE_KEY = 'voiceflow_api_url';
const THEME_STORAGE_KEY = 'voiceflow_theme';
const VOICE_LANG_STORAGE_KEY = 'voiceflow_voice_lang';

interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Resolves the default backend API URL for Expo Go devices, emulators, and web.
 */
export function getDefaultApiBaseUrl(): string {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as unknown as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } })
      .manifest2?.extra?.expoGo?.debuggerHost;

  if (hostUri && Platform.OS !== 'web') {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:4000/api`;
    }
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000/api';
  }

  return 'http://localhost:4000/api';
}

let cachedApiBaseUrl: string | null = null;
let cachedTokens: StoredTokens | null = null;
let refreshPromise: Promise<string | null> | null = null;

export async function loadApiBaseUrl(): Promise<string> {
  if (cachedApiBaseUrl) return cachedApiBaseUrl;
  const saved = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
  cachedApiBaseUrl = saved || getDefaultApiBaseUrl();
  return cachedApiBaseUrl;
}

export async function saveApiBaseUrl(url: string): Promise<string> {
  const normalized = url.trim().replace(/\/+$/, '');
  cachedApiBaseUrl = normalized;
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, normalized);
  return normalized;
}

export async function loadThemePreference(): Promise<'light' | 'dark'> {
  const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export async function saveThemePreference(theme: 'light' | 'dark'): Promise<void> {
  await AsyncStorage.setItem(THEME_STORAGE_KEY, theme);
}

export async function loadVoiceLanguage(): Promise<string> {
  const saved = await AsyncStorage.getItem(VOICE_LANG_STORAGE_KEY);
  return saved || 'auto';
}

export async function saveVoiceLanguage(lang: string): Promise<void> {
  await AsyncStorage.setItem(VOICE_LANG_STORAGE_KEY, lang);
}

export async function loadStoredTokens(): Promise<StoredTokens | null> {
  if (cachedTokens) return cachedTokens;
  const raw = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
  if (!raw) return null;
  try {
    cachedTokens = JSON.parse(raw) as StoredTokens;
    return cachedTokens;
  } catch {
    return null;
  }
}

export async function saveStoredTokens(tokens: StoredTokens | null): Promise<void> {
  cachedTokens = tokens;
  if (!tokens) {
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    return;
  }
  await AsyncStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const tokens = await loadStoredTokens();
  if (!tokens?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const baseUrl = await loadApiBaseUrl();
      const res = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
      if (!res.ok) {
        await saveStoredTokens(null);
        return null;
      }
      const data = (await res.json()) as StoredTokens;
      await saveStoredTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      });
      return data.accessToken;
    } catch {
      await saveStoredTokens(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Executes an authenticated JSON or FormData request against the VoiceFlow AI backend.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const baseUrl = await loadApiBaseUrl();
  const tokens = await loadStoredTokens();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (tokens?.accessToken) {
    headers.Authorization = `Bearer ${tokens.accessToken}`;
  }

  let res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });

  if (
    res.status === 401 &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      headers.Authorization = `Bearer ${nextToken}`;
      res = await fetch(`${baseUrl}${path}`, { ...options, headers });
    }
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      errMsg = Array.isArray(errBody.message)
        ? errBody.message.join(', ')
        : errBody.message || errMsg;
    } catch {
      // keep default error message
    }
    throw new Error(errMsg);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

/**
 * Uploads a recorded audio file from Expo Go (or web) to the NestJS STT + AI pipeline.
 */
export async function uploadVoiceRecording(params: {
  uri: string;
  durationSeconds: number;
  liveTranscript?: string;
  language?: string;
  folderId?: string;
  waveformPeaks?: number[];
}): Promise<{ note?: { id: string; title: string }; audioFile?: { id: string } }> {
  const cleanUri = params.uri.split('?')[0];
  const rawExt = cleanUri.split('.').pop()?.toLowerCase() || '';
  const allowedExts = ['m4a', 'mp4', 'mp3', 'wav', 'ogg', 'webm', 'aac', 'caf', '3gp'];
  const ext = allowedExts.includes(rawExt) ? rawExt : Platform.OS === 'web' ? 'webm' : 'm4a';

  const mimeMap: Record<string, string> = {
    m4a: 'audio/mp4',
    mp4: 'audio/mp4',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    aac: 'audio/aac',
    caf: 'audio/x-caf',
    '3gp': 'audio/3gpp',
  };
  const mimeType = mimeMap[ext] || 'audio/mp4';

  const formData = new FormData();
  const fileName = `voice-note-${Date.now()}.${ext}`;

  if (Platform.OS === 'web') {
    const blob = await (await fetch(params.uri)).blob();
    formData.append('file', blob, fileName);
  } else {
    const normalizedUri =
      params.uri.startsWith('file://') ||
      params.uri.startsWith('content://') ||
      params.uri.startsWith('http')
        ? params.uri
        : `file://${params.uri}`;

    formData.append('file', {
      uri: normalizedUri,
      name: fileName,
      type: mimeType,
    } as unknown as Blob);
  }

  formData.append('durationSeconds', String(Math.max(1, Math.round(params.durationSeconds))));
  formData.append('autoTranscribe', 'true');
  if (params.waveformPeaks?.length) {
    formData.append('waveformPeaks', JSON.stringify(params.waveformPeaks));
  }
  if (params.language && params.language !== 'auto') {
    formData.append('language', params.language);
  }
  if (params.folderId) {
    formData.append('folderId', params.folderId);
  }
  if (params.liveTranscript?.trim()) {
    formData.append('liveTranscript', params.liveTranscript.trim());
  }

  return apiRequest('/voice/upload', {
    method: 'POST',
    body: formData,
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
