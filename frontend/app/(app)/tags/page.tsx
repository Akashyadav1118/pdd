'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Tag } from '@/types';

export default function TagsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [color, setColor] = useState('#8b5cf6');

  const { data: tags } = useQuery({
    queryKey: ['tags'],
    queryFn: () => apiRequest<Tag[]>('/tags'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/tags', { method: 'POST', body: JSON.stringify({ name, color }) }),
    onSuccess: () => {
      setName('');
      queryClient.invalidateQueries({ queryKey: ['tags'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/tags/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tags'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tags</h1>
        <p className="text-sm text-muted-foreground">Manage topic labels across notes and AI extractions.</p>
      </div>

      <Card>
        <CardContent className="p-5 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Tag name (e.g. architecture)"
            data-testid="tag-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            type="color"
            aria-label="Tag color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-10 w-16 rounded-lg border p-1 cursor-pointer"
          />
          <Button
            data-testid="btn-create-tag"
            disabled={!name.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            <Plus className="h-4 w-4" /> Add Tag
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3" data-testid="tags-list">
        {(tags || []).map((tag) => (
          <div key={tag.id} className="flex items-center gap-2 rounded-full border bg-card px-4 py-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tag.color }} />
            <span className="text-sm font-medium">#{tag.name}</span>
            <Badge variant="secondary">{tag._count?.notes ?? 0}</Badge>
            <button
              type="button"
              aria-label={`Delete tag ${tag.name}`}
              data-testid={`delete-tag-${tag.id}`}
              onClick={() => deleteMutation.mutate(tag.id)}
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
