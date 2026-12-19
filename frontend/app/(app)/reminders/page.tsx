'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Reminder } from '@/types';

export default function RemindersPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState(() => new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
  const [frequency, setFrequency] = useState<'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY'>('ONCE');

  const { data: reminders } = useQuery({
    queryKey: ['reminders'],
    queryFn: () => apiRequest<Reminder[]>('/reminders'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title,
          dueAt: new Date(dueAt).toISOString(),
          frequency,
          emailAlert: true,
          inAppAlert: true,
        }),
      }),
    onSuccess: () => {
      setTitle('');
      queryClient.invalidateQueries({ queryKey: ['reminders'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'COMPLETED' }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reminders'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/reminders/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['reminders'] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reminders</h1>
        <p className="text-sm text-muted-foreground">
          Schedule one-time or recurring alerts with in-app & email notifications.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Reminder</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Input
            placeholder="Reminder title..."
            data-testid="reminder-title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            type="datetime-local"
            data-testid="reminder-due-input"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
          />
          <select
            aria-label="Reminder frequency"
            data-testid="reminder-frequency-select"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as any)}
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="ONCE">Once</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
          <Button
            data-testid="btn-create-reminder"
            disabled={!title.trim() || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            <Plus className="h-4 w-4" /> Schedule
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-3" data-testid="reminders-list">
        {(reminders || []).map((r) => (
          <Card key={r.id}>
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium">{r.title}</p>
                  <Badge variant={r.status === 'COMPLETED' ? 'success' : 'secondary'}>{r.status}</Badge>
                  <Badge variant="outline">{r.frequency}</Badge>
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                  <Clock className="h-3 w-3" /> {new Date(r.dueAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {r.status !== 'COMPLETED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid={`complete-reminder-${r.id}`}
                    onClick={() => completeMutation.mutate(r.id)}
                  >
                    <Check className="h-4 w-4" /> Complete
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  data-testid={`delete-reminder-${r.id}`}
                  onClick={() => deleteMutation.mutate(r.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
