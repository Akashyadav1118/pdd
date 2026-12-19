'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { NotificationItem } from '@/types';

export default function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ items: NotificationItem[]; unreadCount: number }>('/notifications'),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiRequest('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Real-time alerts from reminders, AI transcription jobs, and shared notes.
          </p>
        </div>
        <Button
          variant="outline"
          data-testid="btn-mark-all-read"
          onClick={() => markAllMutation.mutate()}
        >
          <CheckCheck className="h-4 w-4" /> Mark All Read
        </Button>
      </div>

      <div className="space-y-3" data-testid="notifications-list">
        {(data?.items || []).map((n) => (
          <Card key={n.id} className={n.isRead ? 'opacity-75' : 'border-primary/40'}>
            <CardContent className="p-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-primary" />
                  <p className="font-medium text-sm">{n.title}</p>
                  <Badge variant="outline">{n.type}</Badge>
                  {!n.isRead && <Badge>New</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{n.message}</p>
              </div>
              <div className="flex items-center gap-1">
                {!n.isRead && (
                  <Button
                    size="sm"
                    variant="ghost"
                    data-testid={`mark-read-${n.id}`}
                    onClick={() => markReadMutation.mutate(n.id)}
                  >
                    Mark read
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteMutation.mutate(n.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {(!data?.items || data.items.length === 0) && (
          <p className="text-sm text-muted-foreground">You are all caught up.</p>
        )}
      </div>
    </div>
  );
}
