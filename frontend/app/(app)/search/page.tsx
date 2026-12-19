'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Search as SearchIcon, Sparkles } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Folder, Note } from '@/types';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [mode, setMode] = useState<'hybrid' | 'semantic' | 'keyword' | 'natural'>('hybrid');
  const [category, setCategory] = useState('');
  const [folderId, setFolderId] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const { data: folders } = useQuery({
    queryKey: ['folders'],
    queryFn: () => apiRequest<Folder[]>('/folders'),
  });

  const params = new URLSearchParams({
    mode,
    ...(submittedQuery && { q: submittedQuery }),
    ...(category && { category }),
    ...(folderId && { folderId }),
    ...(onlyFavorites && { isFavorite: 'true' }),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['search', submittedQuery, mode, category, folderId, onlyFavorites],
    queryFn: () => apiRequest<{ items: Note[]; meta: { total: number } }>(`/search?${params.toString()}`),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Semantic & Keyword Search</h1>
        <p className="text-sm text-muted-foreground">
          Search across titles, transcripts, tags, folders, dates, and vector embeddings.
        </p>
      </div>

      <Card>
        <CardContent className="p-5 space-y-4">
          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <Input
              placeholder='Search by keywords or natural query (e.g. "find my favorite notes from this week")'
              data-testid="search-query-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Button type="submit" data-testid="search-submit-button">
              <SearchIcon className="h-4 w-4" /> Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Search mode"
              data-testid="search-mode-select"
              value={mode}
              onChange={(e) => setMode(e.target.value as any)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="hybrid">Hybrid (Keyword + Semantic)</option>
              <option value="semantic">Semantic Embeddings</option>
              <option value="keyword">Exact Keyword</option>
              <option value="natural">Natural Language Query</option>
            </select>

            <select
              aria-label="Filter folder"
              data-testid="search-folder-select"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All Folders</option>
              {(folders || []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <Input
              placeholder="Category filter..."
              data-testid="search-category-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-44 h-9"
            />

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                data-testid="search-favorites-checkbox"
                checked={onlyFavorites}
                onChange={(e) => setOnlyFavorites(e.target.checked)}
              />
              Favorites only
            </label>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3" data-testid="search-results-list">
        {isLoading ? (
          <p className="text-muted-foreground">Searching notes...</p>
        ) : (
          (data?.items || []).map((note) => (
            <Card key={note.id} className="hover:border-primary/40 transition-colors">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/notes/${note.id}`}>
                    <CardTitle className="text-base hover:text-primary">{note.title}</CardTitle>
                  </Link>
                  <div className="flex items-center gap-2">
                    {note.relevanceScore !== undefined && (
                      <Badge variant="outline">
                        <Sparkles className="h-3 w-3 mr-1" />
                        Score {(note.relevanceScore * 100).toFixed(0)}%
                      </Badge>
                    )}
                    <Badge variant="secondary">{note.category}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {note.shortSummary || note.content}
                </p>
              </CardContent>
            </Card>
          ))
        )}
        {!isLoading && data?.items?.length === 0 && (
          <p className="text-sm text-muted-foreground" data-testid="search-empty">
            No matching notes found.
          </p>
        )}
      </div>
    </div>
  );
}
