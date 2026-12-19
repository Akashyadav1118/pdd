'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Clock,
  FileText,
  HardDrive,
  Mic,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { apiRequest } from '@/services/api';
import { formatBytes } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { VoiceRecorderPanel } from '@/components/voice/voice-recorder-panel';
import type { DashboardData } from '@/types';

const PIE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6'];

export default function DashboardPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { t } = useTranslation();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiRequest<DashboardData>('/users/dashboard'),
  });

  const overview = data?.overview;

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight" data-testid="dashboard-welcome">
            {t('welcomeBack')}, {user?.name || 'Creator'}
          </h1>
          <p className="text-muted-foreground text-sm">
            Here is your voice capture, AI note intelligence, and reminder summary.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/recorder">
            <Button data-testid="quick-action-record">
              <Mic className="h-4 w-4" /> {t('recordVoice')}
            </Button>
          </Link>
          <Link href="/notes?new=true">
            <Button variant="outline" data-testid="quick-action-new-note">
              <Plus className="h-4 w-4" /> {t('newNote')}
            </Button>
          </Link>
          <Link href="/search">
            <Button variant="outline" data-testid="quick-action-search">
              <Search className="h-4 w-4" /> {t('aiSearch')}
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card data-testid="kpi-total-notes">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Notes</CardTitle>
            <FileText className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{isLoading ? '...' : overview?.totalNotes ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.voiceNotesCount ?? 0} from voice capture
            </p>
          </CardContent>
        </Card>

        <Card data-testid="kpi-notes-today">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Notes Created Today</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{isLoading ? '...' : overview?.notesToday ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {overview?.recordingMinutesLast7Days ?? 0} mins recorded this week
            </p>
          </CardContent>
        </Card>

        <Card data-testid="kpi-ai-usage">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">AI Tokens Used</CardTitle>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {isLoading ? '...' : (overview?.aiTokensUsed ?? 0).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Whisper + GPT + Embeddings</p>
          </CardContent>
        </Card>

        <Card data-testid="kpi-storage-usage">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Audio Storage</CardTitle>
            <HardDrive className="h-4 w-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {isLoading ? '...' : formatBytes(overview?.storageUsedBytes ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              of {formatBytes(overview?.storageQuotaBytes ?? 1073741824)} quota
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts + Voice Widget */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2" data-testid="weekly-activity-chart">
          <CardHeader>
            <CardTitle>Weekly Activity</CardTitle>
            <CardDescription>Notes created & voice recordings over the last 7 days</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weeklyActivity || []}>
                <XAxis dataKey="date" tickFormatter={(v) => String(v).slice(5)} fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="notes" name="Notes" fill="#6366f1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="recordings" name="Voice Notes" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card data-testid="category-analytics-chart">
          <CardHeader>
            <CardTitle>Category Breakdown</CardTitle>
            <CardDescription>Distribution across AI-detected categories</CardDescription>
          </CardHeader>
          <CardContent className="h-72 flex flex-col items-center justify-center">
            {(data?.categoryAnalytics?.length || 0) > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.categoryAnalytics}
                    dataKey="count"
                    nameKey="category"
                    innerRadius={50}
                    outerRadius={82}
                    paddingAngle={4}
                  >
                    {(data?.categoryAnalytics || []).map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-sm text-muted-foreground">Create notes to see category analytics.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Voice Recorder Widget + Recent Notes + Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <VoiceRecorderPanel
            compact
            onNoteSaved={(noteId) => router.push(`/notes/${noteId}`)}
          />
        </div>

        <Card className="lg:col-span-1" data-testid="recent-notes-panel">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Notes</CardTitle>
              <CardDescription>Latest captured & edited notes</CardDescription>
            </div>
            <Link href="/notes" className="text-xs text-primary hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.recentNotes || []).map((note) => (
              <Link
                key={note.id}
                href={`/notes/${note.id}`}
                className="block rounded-lg border p-3 hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-sm truncate">{note.title}</p>
                  <Badge variant="secondary">{note.category}</Badge>
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                  {note.shortSummary || note.content}
                </p>
              </Link>
            ))}
            {(!data?.recentNotes || data.recentNotes.length === 0) && (
              <p className="text-sm text-muted-foreground">No notes yet.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-1" data-testid="reminders-overview-panel">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Reminders</CardTitle>
              <CardDescription>Pending action follow-ups</CardDescription>
            </div>
            <Link href="/reminders" className="text-xs text-primary hover:underline">
              Manage
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.upcomingReminders || []).map((rem) => (
              <div key={rem.id} className="rounded-lg border p-3 flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{rem.title}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                    <Clock className="h-3 w-3" />
                    {new Date(rem.dueAt).toLocaleString()}
                  </p>
                </div>
                <Badge>{rem.frequency}</Badge>
              </div>
            ))}
            {(!data?.upcomingReminders || data.upcomingReminders.length === 0) && (
              <p className="text-sm text-muted-foreground">No upcoming reminders.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
