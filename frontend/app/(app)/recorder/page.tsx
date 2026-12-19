'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Terminal } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { VoiceRecorderPanel } from '@/components/voice/voice-recorder-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { AudioFileItem } from '@/types';

export default function RecorderPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [commandText, setCommandText] = useState('');
  const [commandResult, setCommandResult] = useState<string | null>(null);

  const { data: audioFiles } = useQuery({
    queryKey: ['audio-files'],
    queryFn: () => apiRequest<AudioFileItem[]>('/voice/files'),
  });

  const commandMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ detectedIntent: string; resultMessage: string }>('/ai/voice-command', {
        method: 'POST',
        body: JSON.stringify({ commandText }),
      }),
    onSuccess: (res) => {
      setCommandResult(`[${res.detectedIntent}] ${res.resultMessage}`);
      setCommandText('');
      queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Voice Recorder & AI Studio</h1>
        <p className="text-sm text-muted-foreground">
          Record live audio, upload recordings (MP3, WAV, OGG, M4A), or issue natural voice commands.
        </p>
      </div>

      <VoiceRecorderPanel onNoteSaved={(noteId) => router.push(`/notes/${noteId}`)} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card data-testid="voice-command-card">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Terminal className="h-5 w-5 text-primary" />
              Voice Command Recognition
            </CardTitle>
            <CardDescription>
              Try &ldquo;Create a note about sprint retrospective&rdquo; or &ldquo;Remind me to review architecture&rdquo;
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                placeholder="Type or dictate a voice command..."
                data-testid="voice-command-input"
                value={commandText}
                onChange={(e) => setCommandText(e.target.value)}
              />
              <Button
                data-testid="btn-run-voice-command"
                disabled={!commandText.trim() || commandMutation.isPending}
                onClick={() => commandMutation.mutate()}
              >
                Run
              </Button>
            </div>
            {commandResult && (
              <p className="text-sm text-emerald-600 dark:text-emerald-400" data-testid="voice-command-result">
                {commandResult}
              </p>
            )}
          </CardContent>
        </Card>

        <Card data-testid="audio-processing-queue">
          <CardHeader>
            <CardTitle className="text-lg">Recent Audio Uploads</CardTitle>
            <CardDescription>Processing status across Whisper & GPT pipelines</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(audioFiles || []).slice(0, 5).map((af) => (
              <div key={af.id} className="flex items-center justify-between rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{af.originalName}</p>
                  <p className="text-xs text-muted-foreground">
                    {af.format} · {Math.round(af.sizeBytes / 1024)} KB
                  </p>
                </div>
                <Badge variant={af.processingStatus === 'COMPLETED' ? 'success' : 'secondary'}>
                  {af.processingStatus}
                </Badge>
              </div>
            ))}
            {(!audioFiles || audioFiles.length === 0) && (
              <p className="text-sm text-muted-foreground">No audio files uploaded yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
