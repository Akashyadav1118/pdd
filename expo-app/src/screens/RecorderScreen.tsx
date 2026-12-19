import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { apiRequest, uploadVoiceRecording } from '../services/api';
import { VOICE_LANGUAGES } from '../theme';
import type { AudioFileItem, Folder } from '../types';

type CapturePhase = 'idle' | 'recording' | 'paused' | 'stopped';

export function RecorderScreen({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const { colors, voiceLanguage, setVoiceLanguage } = useAuth();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 150);

  const [phase, setPhase] = useState<CapturePhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [waveform, setWaveform] = useState<number[]>(Array(20).fill(0.2));
  const [recordedUri, setRecordedUri] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState(0);

  const [transcriptText, setTranscriptText] = useState('');
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [commandText, setCommandText] = useState('');
  const [commandResult, setCommandResult] = useState<string | null>(null);
  const [audioFiles, setAudioFiles] = useState<AudioFileItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [retranscribingId, setRetranscribingId] = useState<string | null>(null);
  const [runningCommand, setRunningCommand] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const player = useAudioPlayer(recordedUri);
  const playerStatus = useAudioPlayerStatus(player);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const waveRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimers = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (waveRef.current) {
      clearInterval(waveRef.current);
      waveRef.current = null;
    }
  }, []);

  const startTimers = useCallback(() => {
    stopTimers();
    timerRef.current = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    waveRef.current = setInterval(() => {
      setWaveform(Array.from({ length: 20 }, () => Number((0.18 + Math.random() * 0.82).toFixed(2))));
    }, 160);
  }, [stopTimers]);

  const loadData = useCallback(async () => {
    try {
      const [files, folderList] = await Promise.all([
        apiRequest<AudioFileItem[]>('/voice/files'),
        apiRequest<Folder[]>('/folders').catch(() => [] as Folder[]),
      ]);
      setAudioFiles(files || []);
      setFolders(folderList || []);
    } catch {
      // ignore initial queue error
    }
  }, []);

  useEffect(() => {
    loadData();
    return () => {
      stopTimers();
    };
  }, [loadData, stopTimers]);

  const startRecording = async () => {
    setError(null);
    setStatusMessage(null);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError('Microphone permission is required to record voice notes.');
        return;
      }

      try {
        player.pause();
      } catch {
        // ignore if player not loaded
      }

      setRecordedUri(null);
      setRecordedDuration(0);
      setElapsedSec(0);

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        shouldRouteThroughEarpiece: false,
      });

      await recorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY);
      recorder.record();
      setPhase('recording');
      startTimers();
    } catch (err) {
      stopTimers();
      setPhase('idle');
      setError(`Could not start microphone recording: ${(err as Error).message}`);
    }
  };

  const pauseRecording = () => {
    setError(null);
    try {
      recorder.pause();
      stopTimers();
      setPhase('paused');
    } catch (err) {
      setError(`Could not pause recording: ${(err as Error).message}`);
    }
  };

  const resumeRecording = () => {
    setError(null);
    try {
      recorder.record();
      startTimers();
      setPhase('recording');
    } catch (err) {
      setError(`Could not resume recording: ${(err as Error).message}`);
    }
  };

  const stopRecording = async () => {
    setError(null);
    stopTimers();
    const nativeSec = Math.round((recorderState.durationMillis || 0) / 1000);
    const totalSec = Math.max(1, nativeSec, elapsedSec);

    try {
      await recorder.stop();
      const postStatus = recorder.getStatus();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });

      const uri = recorder.uri || postStatus.url || recorderState.url || '';
      if (!uri) {
        setPhase('idle');
        setError('No recording audio file URI was produced by the device.');
        return;
      }

      setRecordedUri(uri);
      setRecordedDuration(totalSec);
      setWaveform(Array(20).fill(0.2));
      setPhase('stopped');
      setStatusMessage('Recording ready. Preview playback or tap Save & AI Summarize.');
    } catch (err) {
      setPhase('idle');
      setError(`Failed to stop recording: ${(err as Error).message}`);
    }
  };

  const discardRecording = () => {
    try {
      player.pause();
    } catch {
      // ignore
    }
    setRecordedUri(null);
    setRecordedDuration(0);
    setElapsedSec(0);
    setPhase('idle');
    setStatusMessage(null);
    setError(null);
  };

  const handleSaveAndSummarize = async () => {
    setError(null);
    setStatusMessage(null);

    if (!recordedUri && !transcriptText.trim()) {
      setError('Record audio or enter transcript text before saving.');
      return;
    }

    setUploading(true);
    try {
      if (recordedUri) {
        const result = await uploadVoiceRecording({
          uri: recordedUri,
          durationSeconds: recordedDuration || Math.max(1, elapsedSec),
          liveTranscript: transcriptText,
          language: voiceLanguage,
          folderId: selectedFolderId || undefined,
          waveformPeaks: waveform,
        });
        setRecordedUri(null);
        setRecordedDuration(0);
        setElapsedSec(0);
        setTranscriptText('');
        setPhase('idle');
        setStatusMessage('Recording uploaded, transcribed, and summarized!');
        await loadData();
        if (result.note?.id) {
          onOpenNote(result.note.id);
        }
        return;
      }

      // Text-only voice note creation matching web VoiceRecorderPanel
      const created = await apiRequest<{ id: string }>('/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Untitled Voice Note',
          content: transcriptText.trim(),
          folderId: selectedFolderId || undefined,
          sourceType: 'VOICE',
          autoAnalyze: false,
        }),
      });
      await apiRequest('/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          noteId: created.id,
          text: transcriptText.trim(),
          language: voiceLanguage === 'auto' ? undefined : voiceLanguage,
        }),
      });
      setTranscriptText('');
      setPhase('idle');
      setStatusMessage('Transcript saved and analyzed by AI!');
      if (created?.id) {
        onOpenNote(created.id);
      }
    } catch (err) {
      setError((err as Error).message || 'Failed to upload or process voice note.');
    } finally {
      setUploading(false);
    }
  };

  const handleRetranscribe = async (audioId: string) => {
    setRetranscribingId(audioId);
    setError(null);
    try {
      const res = await apiRequest<{ note?: { id: string } }>(`/voice/files/${audioId}/transcribe`, {
        method: 'POST',
      });
      setStatusMessage('Audio re-transcribed and AI summary updated.');
      await loadData();
      if (res?.note?.id) {
        onOpenNote(res.note.id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRetranscribingId(null);
    }
  };

  const handleVoiceCommand = async () => {
    if (!commandText.trim()) return;
    setRunningCommand(true);
    setError(null);
    try {
      const res = await apiRequest<{ detectedIntent: string; resultMessage: string }>(
        '/ai/voice-command',
        {
          method: 'POST',
          body: JSON.stringify({ commandText: commandText.trim() }),
        },
      );
      setCommandResult(`[${res.detectedIntent}] ${res.resultMessage}`);
      setCommandText('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunningCommand(false);
    }
  };

  const togglePlayback = () => {
    if (!recordedUri) return;
    try {
      if (playerStatus.playing) {
        player.pause();
      } else {
        if (playerStatus.duration > 0 && playerStatus.currentTime >= playerStatus.duration - 0.2) {
          player.seekTo(0);
        }
        player.play();
      }
    } catch (err) {
      setError(`Playback error: ${(err as Error).message}`);
    }
  };

  const displaySec =
    phase === 'recording' || phase === 'paused'
      ? Math.max(elapsedSec, Math.floor((recorderState.durationMillis || 0) / 1000))
      : recordedDuration;
  const mm = String(Math.floor(displaySec / 60)).padStart(2, '0');
  const ss = String(displaySec % 60).padStart(2, '0');
  const wordCount = transcriptText.trim() ? transcriptText.trim().split(/\s+/).length : 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.heading, { color: colors.text }]}>Voice Recorder &amp; AI Studio</Text>
      <Text style={[styles.subtitle, { color: colors.muted }]}>
        Record live audio with pause/resume, preview playback, or type transcript text for AI structuring.
      </Text>

      {/* Voice Language & Folder Selector */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.smallLabel, { color: colors.muted }]}>Voice Language</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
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

        {folders.length > 0 && (
          <>
            <Text style={[styles.smallLabel, { color: colors.muted, marginTop: 6 }]}>Target Folder</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
              <Pressable
                onPress={() => setSelectedFolderId('')}
                style={[
                  styles.pill,
                  {
                    backgroundColor: !selectedFolderId ? colors.primary : colors.bg,
                    borderColor: !selectedFolderId ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: !selectedFolderId ? '#fff' : colors.text }}>
                  No Folder
                </Text>
              </Pressable>
              {folders.map((f) => {
                const active = selectedFolderId === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setSelectedFolderId(f.id)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? colors.primary : colors.bg,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#fff' : colors.text }}>
                      {f.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}
      </View>

      {/* Main Recorder Card */}
      <View style={[styles.recorderCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.phaseBadge,
              {
                backgroundColor:
                  phase === 'recording'
                    ? colors.dangerSoft
                    : phase === 'paused'
                      ? colors.warningSoft
                      : colors.primarySoft,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color:
                  phase === 'recording'
                    ? colors.danger
                    : phase === 'paused'
                      ? colors.warning
                      : colors.primary,
              }}
            >
              {phase.toUpperCase()}
            </Text>
          </View>
        </View>

        <Text style={[styles.timer, { color: colors.text }]}>
          {mm}:{ss}
        </Text>

        {/* Waveform Bars */}
        <View style={styles.waveformRow}>
          {waveform.map((h, idx) => (
            <View
              key={idx}
              style={[
                styles.waveBar,
                {
                  height: Math.max(6, Math.round(h * 38)),
                  backgroundColor: phase === 'recording' ? colors.danger : colors.primary,
                  opacity: phase === 'recording' ? 0.9 : 0.35,
                },
              ]}
            />
          ))}
        </View>

        <Pressable
          style={[
            styles.micButton,
            { backgroundColor: phase === 'recording' ? colors.danger : colors.primary },
            uploading && styles.micButtonDisabled,
          ]}
          disabled={uploading}
          onPress={phase === 'recording' || phase === 'paused' ? stopRecording : startRecording}
        >
          {uploading ? (
            <ActivityIndicator color="#fff" size="large" />
          ) : (
            <Ionicons
              name={phase === 'recording' || phase === 'paused' ? 'stop' : 'mic'}
              size={34}
              color="#fff"
            />
          )}
        </Pressable>

        {/* Controls: Start / Pause / Resume / Stop / Discard */}
        <View style={styles.controlsRow}>
          {(phase === 'idle' || phase === 'stopped') && (
            <Pressable
              style={[styles.ctrlBtn, { backgroundColor: colors.primary }]}
              onPress={startRecording}
              disabled={uploading}
            >
              <Ionicons name="mic" size={16} color="#fff" />
              <Text style={styles.ctrlBtnText}>{phase === 'stopped' ? 'Re-record' : 'Start'}</Text>
            </Pressable>
          )}
          {phase === 'recording' && (
            <Pressable
              style={[styles.ctrlBtn, { backgroundColor: colors.warning }]}
              onPress={pauseRecording}
            >
              <Ionicons name="pause" size={16} color="#fff" />
              <Text style={styles.ctrlBtnText}>Pause</Text>
            </Pressable>
          )}
          {phase === 'paused' && (
            <Pressable
              style={[styles.ctrlBtn, { backgroundColor: colors.success }]}
              onPress={resumeRecording}
            >
              <Ionicons name="play" size={16} color="#fff" />
              <Text style={styles.ctrlBtnText}>Resume</Text>
            </Pressable>
          )}
          {(phase === 'recording' || phase === 'paused') && (
            <Pressable
              style={[styles.ctrlBtn, { backgroundColor: colors.danger }]}
              onPress={stopRecording}
            >
              <Ionicons name="square" size={14} color="#fff" />
              <Text style={styles.ctrlBtnText}>Stop</Text>
            </Pressable>
          )}
          {recordedUri && phase === 'stopped' && (
            <>
              <Pressable
                style={[styles.ctrlBtn, { backgroundColor: colors.primarySoft }]}
                onPress={togglePlayback}
              >
                <Ionicons
                  name={playerStatus.playing ? 'pause' : 'play'}
                  size={16}
                  color={colors.primary}
                />
                <Text style={[styles.ctrlBtnText, { color: colors.primary }]}>
                  {playerStatus.playing ? 'Pause Audio' : 'Play Audio'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.ctrlBtn, { backgroundColor: colors.dangerSoft }]}
                onPress={discardRecording}
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
                <Text style={[styles.ctrlBtnText, { color: colors.danger }]}>Discard</Text>
              </Pressable>
            </>
          )}
        </View>

        <View style={{ width: '100%', gap: 6 }}>
          <View style={styles.transcriptHeader}>
            <Text style={[styles.smallLabel, { color: colors.text }]}>
              Live / Editable Transcript
            </Text>
            <Text style={[styles.smallLabel, { color: colors.muted }]}>{wordCount} words</Text>
          </View>
          <TextInput
            style={[
              styles.textArea,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
            placeholder="Optional spoken context or type transcript text directly..."
            placeholderTextColor={colors.muted}
            value={transcriptText}
            onChangeText={setTranscriptText}
            multiline
          />
        </View>

        <Pressable
          style={[
            styles.saveMainBtn,
            { backgroundColor: colors.primary },
            (uploading || phase === 'recording' || phase === 'paused') && { opacity: 0.6 },
          ]}
          disabled={uploading || phase === 'recording' || phase === 'paused'}
          onPress={handleSaveAndSummarize}
        >
          {uploading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name="sparkles" size={18} color="#fff" />
          )}
          <Text style={styles.saveMainBtnText}>
            {uploading ? 'Processing with AI...' : 'Save & AI Summarize'}
          </Text>
        </Pressable>

        {statusMessage && (
          <Text style={[styles.successText, { color: colors.success }]}>{statusMessage}</Text>
        )}
        {error && <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>}
      </View>

      {/* Voice Command Recognition */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Voice Command Recognition</Text>
        <Text style={[styles.cardDesc, { color: colors.muted }]}>
          Try &ldquo;Create a note about sprint retrospective&rdquo; or &ldquo;Remind me to review architecture&rdquo;
        </Text>
        <View style={styles.row}>
          <TextInput
            style={[
              styles.input,
              { flex: 1, backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
            ]}
            placeholder="Enter voice command..."
            placeholderTextColor={colors.muted}
            value={commandText}
            onChangeText={setCommandText}
          />
          <Pressable
            style={[styles.runBtn, { backgroundColor: colors.primary }]}
            onPress={handleVoiceCommand}
            disabled={runningCommand}
          >
            <Text style={styles.runBtnText}>{runningCommand ? '...' : 'Run'}</Text>
          </Pressable>
        </View>
        {commandResult && (
          <Text style={[styles.successText, { color: colors.success }]}>{commandResult}</Text>
        )}
      </View>

      {/* Recent Audio Uploads */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.text }]}>Recent Audio Uploads</Text>
        {audioFiles.length === 0 ? (
          <Text style={[styles.cardDesc, { color: colors.muted }]}>
            No audio recordings uploaded yet.
          </Text>
        ) : (
          audioFiles.slice(0, 6).map((af) => (
            <View
              key={af.id}
              style={[styles.audioRow, { borderTopColor: colors.border }]}
            >
              <Pressable
                style={{ flex: 1 }}
                onPress={() => {
                  if (af.note?.id) onOpenNote(af.note.id);
                }}
              >
                <Text style={[styles.audioName, { color: colors.text }]} numberOfLines={1}>
                  {af.note?.title || af.originalName}
                </Text>
                <Text style={[styles.cardDesc, { color: colors.muted }]}>
                  {af.format} · {Math.round(af.sizeBytes / 1024)} KB · {af.durationSeconds}s
                </Text>
              </Pressable>
              <Pressable
                style={[styles.retranscribeBtn, { backgroundColor: colors.primarySoft }]}
                onPress={() => handleRetranscribe(af.id)}
                disabled={retranscribingId === af.id}
              >
                <Ionicons name="refresh" size={14} color={colors.primary} />
              </Pressable>
              <View style={[styles.statusBadge, { backgroundColor: colors.primarySoft }]}>
                <Text style={[styles.statusBadgeText, { color: colors.primary }]}>
                  {af.processingStatus}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  heading: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13 },
  smallLabel: { fontSize: 12, fontWeight: '600' },
  pillRow: { gap: 6, paddingVertical: 4 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  recorderCard: {
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    alignItems: 'center',
    gap: 12,
  },
  statusRow: { width: '100%', alignItems: 'flex-end' },
  phaseBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  timer: { fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  waveformRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    gap: 4,
    width: '100%',
  },
  waveBar: { width: 5, borderRadius: 3 },
  micButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  micButtonDisabled: { opacity: 0.6 },
  controlsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  ctrlBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  transcriptHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  textArea: {
    width: '100%',
    minHeight: 84,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  saveMainBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  saveMainBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  card: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 8,
  },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  cardDesc: { fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  runBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  runBtnText: { color: '#fff', fontWeight: '700' },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  audioName: { fontSize: 14, fontWeight: '600' },
  retranscribeBtn: { padding: 7, borderRadius: 8 },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },
  successText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  errorText: { fontSize: 13, textAlign: 'center' },
});
