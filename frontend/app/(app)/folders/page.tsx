'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Trash2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Folder } from '@/types';

export default function FoldersPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [color, setColor] = useState('#6366f1');

  const { data: folders } = useQuery({
    queryKey: ['folders'],
    queryFn: () => apiRequest<Folder[]>('/folders'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/folders', {
        method: 'POST',
        body: JSON.stringify({ name, color }),
      }),
    onSuccess: () => {
      setName('');
      queryClient.invalidateQueries({ queryKey: ['folders'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/folders/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['folders'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Folders</h1>
        <p className="text-sm text-muted-foreground">Group voice notes into dedicated workspaces.</p>
      </div>

      <Card>
        <CardContent className="p-5 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="New folder name..."
            data-testid="folder-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            type="color"
            aria-label="Folder color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-10 w-16 rounded-lg border p-1 cursor-pointer"
          />
          <Button
            data-testid="btn-create-folder"
            disabled={!name.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            <FolderPlus className="h-4 w-4" /> Create Folder
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="folders-list">
        {(folders || []).map((folder) => (
          <Card key={folder.id}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: folder.color }} />
                {folder.name}
              </CardTitle>
              <Button
                variant="ghost"
                size="icon"
                data-testid={`delete-folder-${folder.id}`}
                onClick={() => deleteMutation.mutate(folder.id)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </CardHeader>
            <CardContent>
              <Badge variant="secondary">{folder._count?.notes ?? 0} notes</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
