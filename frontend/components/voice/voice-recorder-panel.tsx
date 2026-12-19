'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Globe, Loader2, Mic, Pause, Play, Save, Square, Upload, Wand2 } from 'lucide-react';
import { formatDuration } from '@/lib/utils';
import { UI_LANGUAGES, useTranslation, VOICE_LANGUAGES } from '@/lib/i18n';
import { apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface VoiceRecorderPanelProps {
  compact?: boolean;
  onNoteSaved?: (noteId: string) => void;
}

export function VoiceRecorderPanel({ compact = false, onNoteSaved }: VoiceRecorderPanelProps) {
  const { t, language: appLanguage } = useTranslation();
  const voiceLanguage = useAuthStore((s) => s.voiceLanguage || 'auto');
  const setVoiceLanguage = useAuthStore((s) => s.setVoiceLanguage);

  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'stopped'>('idle');
  const [duration, setDuration] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [waveform, setWaveform] = useState<number[]>(Array(24).fill(0.18));
  const [processingState, setProcessingState] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const waveRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const isRecordingActiveRef = useRef(false);
  const committedTranscriptRef = useRef('');
  const latestInterimRef = useRef('');

  useEffect(() => {
    return () => {
      isRecordingActiveRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      if (waveRef.current) clearInterval(waveRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const resolveRecognitionLang = (langOverride?: string): string => {
    const selected = langOverride || voiceLanguage;
    if (selected && selected !== 'auto') return selected;
    const uiMatch = UI_LANGUAGES.find((l) => l.code === appLanguage);
    if (uiMatch && uiMatch.code !== 'en') return uiMatch.bcp47;
    if (typeof navigator !== 'undefined' && navigator.language) return navigator.language;
    return 'en-US';
  };

  const startSpeechRecognition = (langOverride?: string) => {
    const SpeechRec =
      typeof window !== 'undefined' &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    if (!SpeechRec) return;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.lang = resolveRecognitionLang(langOverride);

    rec.onresult = (event: any) => {
      let newlyFinalized = '';
      let currentInterim = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        // Pick highest-confidence alternative
        let bestAlt = result[0];
        for (let a = 1; a < result.length; a++) {
          if ((result[a].confidence || 0) > (bestAlt.confidence || 0)) {
            bestAlt = result[a];
          }
        }
        const piece = (bestAlt?.transcript || '').trim();
        if (!piece) continue;

        if (result.isFinal) {
          newlyFinalized += (newlyFinalized ? ' ' : '') + piece;
        } else {
          currentInterim += (currentInterim ? ' ' : '') + piece;
        }
      }

      if (newlyFinalized) {
        committedTranscriptRef.current = [committedTranscriptRef.current.trim(), newlyFinalized]
          .filter(Boolean)
          .join(' ');
      }
      latestInterimRef.current = currentInterim;
      setInterimText(currentInterim);

      const combined = [committedTranscriptRef.current.trim(), currentInterim]
        .filter(Boolean)
        .join(' ');
      setTranscript(combined);
    };

    rec.onerror = (event: any) => {
      // Recover automatically from transient no-speech or network hiccups while recording
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        isRecordingActiveRef.current = false;
        setErrorMsg('Microphone speech permission denied. Allow microphone access in browser settings.');
      }
    };

    rec.onend = () => {
      // Commit any lingering interim text before auto-restarting so zero words are lost
      if (latestInterimRef.current) {
        committedTranscriptRef.current = [
          committedTranscriptRef.current.trim(),
          latestInterimRef.current,
        ]
          .filter(Boolean)
          .join(' ');
        latestInterimRef.current = '';
        setInterimText('');
        setTranscript(committedTranscriptRef.current);
      }

      if (isRecordingActiveRef.current) {
        try {
          rec.start();
        } catch {
          setTimeout(() => {
            if (isRecordingActiveRef.current) startSpeechRecognition(langOverride);
          }, 150);
        }
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
    } catch {
      // ignore startup race
    }
  };

  const stopSpeechRecognition = () => {
    isRecordingActiveRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (latestInterimRef.current) {
      committedTranscriptRef.current = [
        committedTranscriptRef.current.trim(),
        latestInterimRef.current,
      ]
        .filter(Boolean)
        .join(' ');
      latestInterimRef.current = '';
      setInterimText('');
      setTranscript(committedTranscriptRef.current);
    }
  };

  const startAnimations = () => {
    timerRef.current = setInterval(() => {
      setDuration((d) => d + 1);
    }, 1000);
    waveRef.current = setInterval(() => {
      setWaveform((prev) => prev.map(() => Number((0.15 + Math.random() * 0.85).toFixed(2))));
    }, 140);
  };

  const stopAnimations = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (waveRef.current) clearInterval(waveRef.current);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setAudioBlob(null);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setDuration(0);
    committedTranscriptRef.current = '';
    latestInterimRef.current = '';
    setTranscript('');
    setInterimText('');
    chunksRef.current = [];

    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          setAudioBlob(blob);
          setAudioUrl(URL.createObjectURL(blob));
          stream.getTracks().forEach((tr) => tr.stop());
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      }

      isRecordingActiveRef.current = true;
      startSpeechRecognition();
      setStatus('recording');
      startAnimations();
    } catch (err) {
      isRecordingActiveRef.current = false;
      setErrorMsg(
        `Microphone access unavailable (${(err as Error).message}). You can still upload an audio file or type transcript text below.`,
      );
      setStatus('idle');
    }
  };

  const pauseRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
    stopSpeechRecognition();
    stopAnimations();
    setStatus('paused');
  };

  const resumeRecording = () => {
    committedTranscriptRef.current = transcript.trim();
    if (mediaRecorderRef.current?.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
    isRecordingActiveRef.current = true;
    startSpeechRecognition();
    startAnimations();
    setStatus('recording');
  };

  const stopRecording = () => {
    stopSpeechRecognition();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    stopAnimations();
    setWaveform(Array(24).fill(0.18));
    setStatus('stopped');
  };

  const handleLanguageChange = (nextLang: string) => {
    setVoiceLanguage(nextLang);
    if (status === 'recording' && isRecordingActiveRef.current) {
      committedTranscriptRef.current = transcript.trim();
      startSpeechRecognition(nextLang);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setProcessingState('Uploading & transcribing audio...');

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('durationSeconds', String(duration || 30));
      formData.append('waveformPeaks', JSON.stringify(waveform));
      formData.append('language', voiceLanguage);
      if (transcript.trim()) formData.append('liveTranscript', transcript.trim());

      const res = await apiRequest<{ note: { id: string } }>('/voice/upload', {
        method: 'POST',
        body: formData,
      });
      setProcessingState(null);
      if (res?.note?.id && onNoteSaved) onNoteSaved(res.note.id);
    } catch (err) {
      setProcessingState(null);
      setErrorMsg((err as Error).message);
    }
  };

  const handleSaveVoiceNote = async () => {
    setErrorMsg(null);
    setProcessingState('Processing with AI...');
    const finalTranscript = [transcript.trim()].filter(Boolean).join(' ');

    try {
      if (audioBlob) {
        const formData = new FormData();
        formData.append('file', audioBlob, `voice-note-${Date.now()}.ogg`);
        formData.append('durationSeconds', String(duration));
        formData.append('waveformPeaks', JSON.stringify(waveform));
        formData.append('language', voiceLanguage);
        if (finalTranscript) formData.append('liveTranscript', finalTranscript);

        const res = await apiRequest<{ note: { id: string } }>('/voice/upload', {
          method: 'POST',
          body: formData,
        });
        setProcessingState(null);
        if (res?.note?.id && onNoteSaved) onNoteSaved(res.note.id);
        return;
      }

      if (!finalTranscript) {
        setProcessingState(null);
        setErrorMsg('Record audio or enter transcript text before saving.');
        return;
      }

      const created = await apiRequest<{ id: string }>('/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Untitled Voice Note',
          content: finalTranscript,
          sourceType: 'VOICE',
          autoAnalyze: false,
        }),
      });
      await apiRequest('/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ noteId: created.id, text: finalTranscript, language: voiceLanguage }),
      });
      setProcessingState(null);
      if (created?.id && onNoteSaved) onNoteSaved(created.id);
    } catch (err) {
      setProcessingState(null);
      setErrorMsg((err as Error).message);
    }
  };

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return (
    <Card className="overflow-hidden border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Mic className="h-5 w-5 text-primary" />
            {t('voiceCaptureTitle')}
          </CardTitle>
          <CardDescription>{t('voiceCaptureDesc')}</CardDescription>
        </div>
        <Badge
          data-testid="recording-status-badge"
          variant={status === 'recording' ? 'destructive' : status === 'paused' ? 'default' : 'secondary'}
        >
          {status.toUpperCase()}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2">
          <label htmlFor="voice-lang-select" className="text-xs font-medium flex items-center gap-1.5">
            <Globe className="h-3.5 w-3.5 text-primary" />
            {t('voiceLanguage')}
          </label>
          <select
            id="voice-lang-select"
            data-testid="voice-language-select"
            value={voiceLanguage}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs font-medium max-w-xs"
          >
            {VOICE_LANGUAGES.map((vl) => (
              <option key={vl.code} value={vl.code}>
                {vl.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl bg-muted/50 p-6 border">
          <motion.button
            type="button"
            data-testid="mic-record-button"
            aria-label={status === 'recording' ? 'Stop recording' : 'Start recording'}
            onClick={status === 'recording' ? stopRecording : startRecording}
            animate={status === 'recording' ? { scale: [1, 1.07, 1] } : { scale: 1 }}
            transition={{ repeat: status === 'recording' ? Infinity : 0, duration: 1.4 }}
            className={`h-20 w-20 rounded-full flex items-center justify-center shadow-lg transition-colors ${
              status === 'recording'
                ? 'bg-destructive text-white ring-4 ring-destructive/30'
                : 'bg-primary text-white hover:bg-primary/90'
            }`}
          >
            {status === 'recording' ? <Square className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
          </motion.button>

          <p className="mt-3 text-2xl font-mono font-semibold" data-testid="recording-timer">
            {formatDuration(duration)}
          </p>

          <div
            className="mt-4 flex items-center justify-center gap-1 h-12 w-full max-w-md"
            aria-label="Audio waveform"
            data-testid="audio-waveform"
          >
            {waveform.map((height, idx) => (
              <motion.span
                key={idx}
                className="w-1.5 rounded-full bg-primary/80"
                animate={{ height: `${Math.max(14, height * 100)}%` }}
                transition={{ duration: 0.12 }}
              />
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {status === 'idle' || status === 'stopped' ? (
              <Button data-testid="btn-start-recording" onClick={startRecording}>
                <Mic className="h-4 w-4" /> {t('start')}
              </Button>
            ) : null}
            {status === 'recording' && (
              <Button variant="secondary" data-testid="btn-pause-recording" onClick={pauseRecording}>
                <Pause className="h-4 w-4" /> {t('pause')}
              </Button>
            )}
            {status === 'paused' && (
              <Button variant="secondary" data-testid="btn-resume-recording" onClick={resumeRecording}>
                <Play className="h-4 w-4" /> {t('resume')}
              </Button>
            )}
            {(status === 'recording' || status === 'paused') && (
              <Button variant="destructive" data-testid="btn-stop-recording" onClick={stopRecording}>
                <Square className="h-4 w-4" /> {t('stop')}
              </Button>
            )}

            <label className="cursor-pointer">
              <input
                type="file"
                accept=".mp3,.wav,.ogg,.m4a,audio/*"
                className="hidden"
                data-testid="audio-file-input"
                onChange={handleFileUpload}
              />
              <span className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border bg-background hover:bg-accent text-sm font-medium">
                <Upload className="h-4 w-4" /> {t('uploadAudio')}
              </span>
            </label>
          </div>

          {audioUrl && (
            <audio
              controls
              src={audioUrl}
              className="mt-4 w-full max-w-md"
              data-testid="audio-playback-player"
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="transcript-preview" className="text-sm font-medium flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-primary" />
              Live Word-by-Word Transcript
            </label>
            <Badge variant="outline" data-testid="transcript-word-count">
              {wordCount} words
            </Badge>
          </div>
          <Textarea
            id="transcript-preview"
            data-testid="transcription-preview"
            placeholder="Every word you speak appears here live in your selected language (or auto-transcribed via Whisper when saved)..."
            value={transcript}
            onChange={(e) => {
              committedTranscriptRef.current = e.target.value;
              setTranscript(e.target.value);
            }}
            rows={compact ? 3 : 5}
          />
          {interimText && (
            <p className="text-xs text-primary animate-pulse" data-testid="live-interim-speech">
              Listening: {interimText}
            </p>
          )}
        </div>

        {errorMsg && (
          <p className="text-sm text-destructive" role="alert" data-testid="recorder-error">
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-end gap-3">
          {processingState && (
            <span className="text-sm text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {processingState}
            </span>
          )}
          <Button
            data-testid="btn-save-voice-note"
            disabled={Boolean(processingState)}
            onClick={handleSaveVoiceNote}
          >
            <Save className="h-4 w-4" />
            {t('saveAndSummarize')}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
