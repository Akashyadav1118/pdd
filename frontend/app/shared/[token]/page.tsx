'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/services/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function SharedNoteViewerPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading, error } = useQuery({
    queryKey: ['shared-note', token],
    queryFn: () => apiRequest<any>(`/notes/shared/${token}`),
  });

  if (isLoading) return <div className="p-8 text-center">Loading shared note...</div>;
  if (error || !data) return <div className="p-8 text-center text-destructive">Shared note unavailable.</div>;

  return (
    <div className="min-h-screen bg-muted/30 p-6 flex justify-center">
      <Card className="w-full max-w-3xl h-fit">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{data.note.title}</CardTitle>
            <Badge>{data.note.category}</Badge>
          </div>
          <CardDescription>Shared by {data.ownerName}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{data.note.content}</p>
          {data.note.shortSummary && (
            <div className="rounded-lg bg-muted p-4">
              <h3 className="text-sm font-semibold mb-1">AI Summary</h3>
              <p className="text-sm text-muted-foreground">{data.note.shortSummary}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
