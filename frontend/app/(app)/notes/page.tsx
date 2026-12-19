'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Copy,
  Download,
  FileText,
  Pin,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { apiRequest, API_BASE_URL } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Folder, Note } from '@/types';

type TabMode = 'active' | 'favorites' | 'archived' | 'trash';

function NotesPageContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [tab, setTab] = useState<TabMode>('active');
  const [page, setPage] = useState(1);
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [createFolderId, setCreateFolderId] = useState<string>('');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('Work');
  const [newTags, setNewTags] = useState('');

  useEffect(() => {
    if (searchParams.get('new') === 'true') {
      setShowCreate(true);
    }
  }, [searchParams]);

  const queryParams = new URLSearchParams({
    page: String(page),
    limit: '9',
    ...(selectedFolder && { folderId: selectedFolder }),
    ...(tab === 'favorites' && { isFavorite: 'true' }),
    ...(tab === 'archived' && { isArchived: 'true' }),
    ...(tab === 'trash' && { includeDeleted: 'true' }),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['notes', tab, page, selectedFolder],
    queryFn: () =>
      apiRequest<{ items: Note[]; meta: { total: number; page: number; totalPages: number } }>(
        `/notes?${queryParams.toString()}`,
      ),
  });

  const { data: folders } = useQuery({
    queryKey: ['folders'],
    queryFn: () => apiRequest<Folder[]>('/folders'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          content: newContent,
          category: newCategory,
          folderId: createFolderId || selectedFolder || undefined,
          tags: newTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          autoAnalyze: true,
        }),
      }),
    onSuccess: () => {
      setNewTitle('');
      setNewContent('');
      setNewTags('');
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const updateFlagMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, any> }) =>
      apiRequest(`/notes/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notes'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notes'] }),
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notes/${id}/restore`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notes'] }),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notes/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notes'] }),
  });

  const handleExport = async (noteId: string, format: 'md' | 'txt' | 'json') => {
    const res = await fetch(`${API_BASE_URL}/notes/${noteId}/export?format=${format}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `note-${noteId}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Notes</h1>
          <p className="text-sm text-muted-foreground">
            Organize, edit, pin, favorite, archive, restore, and export notes.
          </p>
        </div>
        <Button data-testid="btn-open-create-note" onClick={() => setShowCreate(!showCreate)}>
          <Plus className="h-4 w-4" /> Create Note
        </Button>
      </div>

      {showCreate && (
        <Card data-testid="create-note-card">
          <CardHeader>
            <CardTitle className="text-lg">Create Structured Note</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              placeholder="Note title"
              data-testid="create-note-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <Textarea
              placeholder="Write your note content..."
              data-testid="create-note-content"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              rows={4}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                placeholder="Category (e.g. Work, Engineering)"
                data-testid="create-note-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
              />
              <Input
                placeholder="Tags (comma-separated, e.g. sprint, roadmap)"
                data-testid="create-note-tags"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
              />
              <select
                aria-label="Assign folder"
                data-testid="create-note-folder"
                value={createFolderId}
                onChange={(e) => setCreateFolderId(e.target.value)}
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">No Folder</option>
                {(folders || []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
              <Button
                data-testid="btn-submit-create-note"
                disabled={!newTitle.trim() || !newContent.trim() || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                Save & AI Enrich
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          {(['active', 'favorites', 'archived', 'trash'] as TabMode[]).map((t) => (
            <Button
              key={t}
              size="sm"
              variant={tab === t ? 'default' : 'outline'}
              data-testid={`notes-tab-${t}`}
              onClick={() => {
                setTab(t);
                setPage(1);
              }}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </Button>
          ))}
        </div>

        <select
          aria-label="Filter by folder"
          data-testid="notes-folder-filter"
          value={selectedFolder}
          onChange={(e) => {
            setSelectedFolder(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="">All Folders</option>
          {(folders || []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>

      {/* Notes Grid */}
      {isLoading ? (
        <p className="text-muted-foreground">Loading notes...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="notes-grid">
          {(data?.items || []).map((note) => (
            <Card key={note.id} className="flex flex-col justify-between hover:border-primary/40">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/notes/${note.id}`} className="font-semibold hover:text-primary line-clamp-1">
                    {note.title}
                  </Link>
                  <Badge variant="secondary">{note.category}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 flex-1 flex flex-col justify-between">
                <p className="text-sm text-muted-foreground line-clamp-3">
                  {note.shortSummary || note.content}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {note.tags.map((t) => (
                    <Badge key={t.id} variant="outline">
                      #{t.name}
                    </Badge>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t">
                  <div className="flex items-center gap-1">
                    {tab !== 'trash' ? (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Pin note"
                          data-testid={`pin-note-${note.id}`}
                          onClick={() =>
                            updateFlagMutation.mutate({
                              id: note.id,
                              payload: { isPinned: !note.isPinned },
                            })
                          }
                        >
                          <Pin className={`h-4 w-4 ${note.isPinned ? 'text-primary fill-primary' : ''}`} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Favorite note"
                          data-testid={`favorite-note-${note.id}`}
                          onClick={() =>
                            updateFlagMutation.mutate({
                              id: note.id,
                              payload: { isFavorite: !note.isFavorite },
                            })
                          }
                        >
                          <Star
                            className={`h-4 w-4 ${note.isFavorite ? 'text-amber-500 fill-amber-500' : ''}`}
                          />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Archive note"
                          data-testid={`archive-note-${note.id}`}
                          onClick={() =>
                            updateFlagMutation.mutate({
                              id: note.id,
                              payload: { isArchived: !note.isArchived },
                            })
                          }
                        >
                          <Archive className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Duplicate note"
                          data-testid={`duplicate-note-${note.id}`}
                          onClick={() => duplicateMutation.mutate(note.id)}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Export Markdown"
                          data-testid={`export-note-${note.id}`}
                          onClick={() => handleExport(note.id, 'md')}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Move to trash"
                          data-testid={`delete-note-${note.id}`}
                          onClick={() => deleteMutation.mutate(note.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        data-testid={`restore-note-${note.id}`}
                        onClick={() => restoreMutation.mutate(note.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </Button>
                    )}
                  </div>
                  <Link href={`/notes/${note.id}`}>
                    <Button size="sm" variant="ghost">
                      <FileText className="h-3.5 w-3.5" /> Open
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {data?.meta && data.meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2" data-testid="notes-pagination">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            data-testid="pagination-prev"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground" data-testid="pagination-info">
            Page {data.meta.page} of {data.meta.totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= data.meta.totalPages}
            data-testid="pagination-next"
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

export default function NotesPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Loading notes...</p>}>
      <NotesPageContent />
    </Suspense>
  );
}
