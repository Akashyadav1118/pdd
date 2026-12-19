'use client';

import { useRef, useState } from 'react';
import { UI_LANGUAGES } from '@/lib/i18n';
import { API_BASE_URL } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';

export function useTextToSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const appLanguage = useAuthStore((s) => s.language || 'en');
  const voiceLanguage = useAuthStore((s) => s.voiceLanguage || 'auto');

  const stop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const resolveBcp47 = () => {
    if (voiceLanguage && voiceLanguage !== 'auto') return voiceLanguage;
    return UI_LANGUAGES.find((l) => l.code === appLanguage)?.bcp47 || 'en-US';
  };

  const speak = async (opts: {
    noteId?: string;
    text?: string;
    target?: 'summary' | 'content';
    voice?: string;
    speed?: number;
    language?: string;
  }) => {
    stop();
    setIsSpeaking(true);
    const langTag = opts.language || resolveBcp47();

    try {
      const res = await fetch(`${API_BASE_URL}/ai/tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ ...opts, language: langTag }),
      });

      if (!res.ok) throw new Error('TTS request failed');

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('audio/')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setIsSpeaking(false);
        };
        await audio.play();
        return;
      }

      const data = await res.json();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && data.text) {
        const utterance = new SpeechSynthesisUtterance(data.text);
        utterance.lang = langTag;
        utterance.rate = opts.speed || 1.0;
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } else {
        setIsSpeaking(false);
      }
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && opts.text) {
        const utterance = new SpeechSynthesisUtterance(opts.text);
        utterance.lang = langTag;
        utterance.rate = opts.speed || 1.0;
        utterance.onend = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } else {
        setIsSpeaking(false);
      }
    }
  };

  return { isSpeaking, speak, stop };
}
