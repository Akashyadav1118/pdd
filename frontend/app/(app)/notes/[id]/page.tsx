'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckSquare,
  Download,
  Loader2,
  Save,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { API_BASE_URL, apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { useTextToSpeech } from '@/hooks/use-tts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { ActionItem, Folder, Note } from '@/types';

function AuthenticatedAudioPlayer({ audioId, originalName }: { audioId: string; originalName: string }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    if (!accessToken) return;

    fetch(`${API_BASE_URL}/voice/files/${audioId}/stream`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (active && blob) {
          createdUrl = URL.createObjectURL(blob);
          setBlobUrl(createdUrl);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [audioId, accessToken]);

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{originalName}</p>
      {blobUrl ? (
        <audio controls src={blobUrl} className="w-full" data-testid={`audio-player-${audioId}`} />
      ) : (
        <p className="text-xs text-muted-foreground">Audio stream unavailable or loading...</p>
      )}
    </div>
  );
}

export default function NoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const { isSpeaking, speak, stop } = useTextToSpeech();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('General');
  const [folderId, setFolderId] = useState<string>('');
  const [tagsInput, setTagsInput] = useState('');
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const { data: note, isLoading } = useQuery({
    queryKey: ['note', id],
    queryFn: () => apiRequest<Note>(`/notes/${id}`),
  });

  const { data: folders } = useQuery({
    queryKey: ['folders'],
    queryFn: () => apiRequest<Folder[]>('/folders'),
  });

  const { data: recommendations } = useQuery({
    queryKey: ['note-recommendations', id],
    queryFn: () =>
      apiRequest<
        { id: string; title: string; shortSummary?: string; category: string; similarityScore: number }[]
      >(`/ai/notes/${id}/recommendations`),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (note) {
      setTitle(note.title);
      setContent(note.content);
      setCategory(note.category);
      setFolderId(note.folderId || '');
      setTagsInput(note.tags.map((t) => t.name).join(', '));
    }
  }, [note]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/notes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          content,
          category,
          folderId: folderId || null,
          tags: tagsInput
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      }),
    onSuccess: () => {
      setSavedBanner('Note changes saved.');
      setTimeout(() => setSavedBanner(null), 3000);
      queryClient.invalidateQueries({ queryKey: ['note', id] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
  });

  const toggleActionItemMutation = useMutation({
    mutationFn: (nextItems: ActionItem[]) =>
      apiRequest(`/notes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ actionItems: nextItems }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['note', id] }),
  });

  const aiProcessMutation = useMutation({
    mutationFn: () => apiRequest(`/ai/notes/${id}/process`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['note', id] });
      queryClient.invalidateQueries({ queryKey: ['note-recommendations', id] });
    },
  });

  const shareMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ shareToken: string }>(`/notes/${id}/share`, {
        method: 'POST',
        body: JSON.stringify({ isPublicLink: true, permission: 'VIEW' }),
      }),
    onSuccess: (data) => {
      setShareUrl(`${window.location.origin}/shared/${data.shareToken}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      router.push('/notes');
    },
  });

  const handleExport = async (format: 'md' | 'txt' | 'json') => {
    const res = await fetch(`${API_BASE_URL}/notes/${id}/export?format=${format}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `note-${id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) return <p className="text-muted-foreground">Loading note...</p>;
  if (!note) return <p className="text-destructive">Note not found.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => router.push('/notes')} data-testid="btn-back-notes">
          <ArrowLeft className="h-4 w-4" /> Back to Notes
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {isSpeaking ? (
            <Button variant="destructive" onClick={stop} data-testid="btn-tts-stop">
              <VolumeX className="h-4 w-4" /> Stop Audio
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                data-testid="btn-tts-read-note"
                onClick={() =>
                  speak({
                    noteId: id,
                    target: 'content',
                    voice: user?.preferredTtsVoice || 'alloy',
                    speed: user?.preferredTtsSpeed || 1.0,
                  })
                }
              >
                <Volume2 className="h-4 w-4" /> Read Note
              </Button>
              <Button
                variant="outline"
                data-testid="btn-tts-read-summary"
                onClick={() =>
                  speak({
                    noteId: id,
                    target: 'summary',
                    voice: user?.preferredTtsVoice || 'alloy',
                    speed: user?.preferredTtsSpeed || 1.0,
                  })
                }
              >
                <Volume2 className="h-4 w-4" /> Read Summary
              </Button>
            </>
          )}

          <Button
            variant="outline"
            data-testid="btn-ai-summarize"
            disabled={aiProcessMutation.isPending}
            onClick={() => aiProcessMutation.mutate()}
          >
            {aiProcessMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            AI Analyze & Summarize
          </Button>

          <Button variant="outline" data-testid="btn-share-note" onClick={() => shareMutation.mutate()}>
            <Share2 className="h-4 w-4" /> Share
          </Button>

          <Button variant="outline" data-testid="btn-export-md" onClick={() => handleExport('md')}>
            <Download className="h-4 w-4" /> MD
          </Button>
          <Button variant="outline" data-testid="btn-export-txt" onClick={() => handleExport('txt')}>
            TXT
          </Button>
          <Button variant="outline" data-testid="btn-export-json" onClick={() => handleExport('json')}>
            JSON
          </Button>

          <Button
            variant="ghost"
            data-testid="btn-delete-note-detail"
            onClick={() => deleteMutation.mutate()}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>

          <Button
            data-testid="btn-save-note"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="h-4 w-4" /> Save
          </Button>
        </div>
      </div>

      {savedBanner && (
        <div
          className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400"
          data-testid="note-saved-banner"
        >
          {savedBanner}
        </div>
      )}

      {shareUrl && (
        <div
          className="rounded-lg border bg-primary/5 p-3 text-sm flex items-center justify-between gap-2"
          data-testid="share-link-banner"
        >
          <span className="truncate">Shareable Link: {shareUrl}</span>
          <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(shareUrl)}>
            Copy
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  data-testid="note-editor-title"
                  className="text-lg font-semibold"
                />
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  data-testid="note-editor-category"
                  className="sm:w-40"
                />
                <select
                  aria-label="Note folder"
                  data-testid="note-editor-folder"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm sm:w-44"
                >
                  <option value="">No Folder</option>
                  {(folders || []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={12}
                data-testid="note-editor-content"
              />

              <div className="space-y-1.5">
                <label htmlFor="note-tags-input" className="text-xs font-medium text-muted-foreground">
                  Tags (comma-separated)
                </label>
                <Input
                  id="note-tags-input"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="meeting, roadmap, voice-memo"
                  data-testid="note-editor-tags"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {note.tags.map((t) => (
                  <Badge key={t.id} variant="outline">
                    #{t.name}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          {note.audioFiles && note.audioFiles.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Attached Audio Recording</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {note.audioFiles.map((af) => (
                  <AuthenticatedAudioPlayer
                    key={af.id}
                    audioId={af.id}
                    originalName={af.originalName}
                  />
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card data-testid="ai-summary-panel">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" /> AI Intelligence
              </CardTitle>
              <CardDescription>Summaries, key points, and action items</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <h4 className="font-semibold mb-1">Short Summary</h4>
                <p className="text-muted-foreground" data-testid="note-short-summary">
                  {note.shortSummary || 'Click "AI Analyze & Summarize" to generate.'}
                </p>
              </div>
              {note.detailedSummary && (
                <div>
                  <h4 className="font-semibold mb-1">Detailed Summary</h4>
                  <p className="text-muted-foreground">{note.detailedSummary}</p>
                </div>
              )}
              {Array.isArray(note.keyPoints) && note.keyPoints.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1">Key Points</h4>
                  <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                    {note.keyPoints.map((kp, i) => (
                      <li key={i}>{kp}</li>
                    ))}
                  </ul>
                </div>
              )}
              {Array.isArray(note.actionItems) && note.actionItems.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1">Action Items</h4>
                  <ul className="space-y-1.5">
                    {note.actionItems.map((ai, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (note.actionItems || []).map((item, idx) =>
                              idx === i ? { ...item, completed: !item.completed } : item,
                            );
                            toggleActionItemMutation.mutate(next);
                          }}
                          className="flex items-start gap-2 text-left hover:text-primary transition-colors"
                        >
                          {ai.completed ? (
                            <CheckSquare className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                          ) : (
                            <Square className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                          )}
                          <span className={ai.completed ? 'line-through text-muted-foreground' : ''}>
                            {ai.text}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <Card data-testid="ai-recommendations-panel">
            <CardHeader>
              <CardTitle className="text-base">Recommended Related Notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(recommendations || []).map((rec) => (
                <Link
                  key={rec.id}
                  href={`/notes/${rec.id}`}
                  className="block rounded-lg border p-2.5 hover:bg-muted/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium truncate">{rec.title}</p>
                    <Badge variant="outline">{Math.round(rec.similarityScore * 100)}%</Badge>
                  </div>
                </Link>
              ))}
              {(!recommendations || recommendations.length === 0) && (
                <p className="text-xs text-muted-foreground">No related notes found yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
