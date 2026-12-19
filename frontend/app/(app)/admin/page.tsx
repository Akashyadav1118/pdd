'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ShieldAlert, Users } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const { data: overview, error } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiRequest<any>('/admin/overview'),
    enabled: user?.role === 'ADMIN',
  });

  const { data: users } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiRequest<any[]>('/admin/users'),
    enabled: user?.role === 'ADMIN',
  });

  const { data: moderationNotes } = useQuery({
    queryKey: ['admin-moderation'],
    queryFn: () => apiRequest<any[]>('/admin/moderation/notes'),
    enabled: user?.role === 'ADMIN',
  });

  const toggleSuspendMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const moderateMutation = useMutation({
    mutationFn: ({ id, isModerated }: { id: string; isModerated: boolean }) =>
      apiRequest(`/admin/moderation/notes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          isModerated,
          moderationReason: isModerated ? 'Flagged by admin review' : null,
        }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-moderation'] }),
  });

  if (user?.role !== 'ADMIN') {
    return (
      <Card>
        <CardContent className="p-6">
          <p className="text-destructive font-medium" data-testid="admin-forbidden">
            Access Denied: Administrator privileges are required to view this console.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return <p className="text-destructive">Failed to load admin overview.</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Console</h1>
        <p className="text-sm text-muted-foreground">
          User management, AI usage monitoring, system health, subscriptions, and moderation.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Total Users</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{overview?.metrics?.totalUsers ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Platform Notes</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{overview?.metrics?.totalNotes ?? 0}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Global AI Tokens</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {(overview?.metrics?.totalAiTokensUsed ?? 0).toLocaleString()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">System Health</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-600">
            {overview?.systemHealth?.status?.toUpperCase() || 'OK'}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Users className="h-5 w-5 text-primary" /> User Management
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">AI Tokens</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(users || []).map((u) => (
                <tr key={u.id} className="border-b">
                  <td className="py-2.5 pr-4 font-medium">{u.name}</td>
                  <td className="py-2.5 pr-4">{u.email}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant="outline">{u.role}</Badge>
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={u.status === 'ACTIVE' ? 'success' : 'destructive'}>{u.status}</Badge>
                  </td>
                  <td className="py-2.5 pr-4">{u.aiTokensUsed.toLocaleString()}</td>
                  <td className="py-2.5">
                    {u.role !== 'ADMIN' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          toggleSuspendMutation.mutate({
                            id: u.id,
                            status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                          })
                        }
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldAlert className="h-5 w-5 text-amber-500" /> Content Moderation
            </CardTitle>
            <CardDescription>Review and flag notes if policy violations occur</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(moderationNotes || []).slice(0, 8).map((n) => (
              <div key={n.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">{n.title}</p>
                  <p className="text-xs text-muted-foreground">{n.user?.email}</p>
                </div>
                <Button
                  size="sm"
                  variant={n.isModerated ? 'destructive' : 'outline'}
                  onClick={() => moderateMutation.mutate({ id: n.id, isModerated: !n.isModerated })}
                >
                  {n.isModerated ? 'Flagged' : 'Flag'}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Activity className="h-5 w-5 text-primary" /> Audit Activity Logs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(overview?.recentLogs || []).slice(0, 8).map((log: any) => (
              <div key={log.id} className="flex items-center justify-between text-xs border-b py-2">
                <span>
                  <strong>{log.action}</strong> ({log.resource}) — {log.user?.email || 'system'}
                </span>
                <span className="text-muted-foreground">{new Date(log.createdAt).toLocaleTimeString()}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
