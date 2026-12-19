export type UserRole = 'USER' | 'PREMIUM' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  role: UserRole;
  status: string;
  emailVerified: boolean;
  preferredTheme: 'light' | 'dark' | 'system';
  preferredTtsVoice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';
  preferredTtsSpeed: number;
  aiTokensUsed: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
  createdAt: string;
}

export interface Folder {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  parentId?: string | null;
  _count?: { notes: number };
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  _count?: { notes: number };
}

export interface ActionItem {
  text: string;
  completed: boolean;
  dueDate?: string;
}

export interface AudioFileItem {
  id: string;
  originalName: string;
  storageUrl: string;
  mimeType: string;
  format: 'MP3' | 'WAV' | 'OGG' | 'M4A';
  sizeBytes: number;
  durationSeconds: number;
  waveformPeaks?: number[];
  processingStatus: 'UPLOADED' | 'TRANSCRIBING' | 'SUMMARIZING' | 'COMPLETED' | 'FAILED';
  transcriptText?: string;
}

export interface Note {
  id: string;
  folderId?: string | null;
  folder?: { id: string; name: string; color: string } | null;
  title: string;
  content: string;
  rawTranscript?: string | null;
  cleanedTranscript?: string | null;
  shortSummary?: string | null;
  detailedSummary?: string | null;
  keyPoints?: string[] | null;
  actionItems?: ActionItem[] | null;
  category: string;
  isPinned: boolean;
  isFavorite: boolean;
  isArchived: boolean;
  wordCount: number;
  sourceType: 'TEXT' | 'VOICE' | 'IMPORT';
  tags: Tag[];
  audioFiles?: AudioFileItem[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  relevanceScore?: number;
  semanticScore?: number;
}

export interface Reminder {
  id: string;
  noteId?: string | null;
  note?: { id: string; title: string } | null;
  title: string;
  description?: string | null;
  dueAt: string;
  frequency: 'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  status: 'PENDING' | 'SENT' | 'COMPLETED' | 'DISMISSED';
  emailAlert: boolean;
  inAppAlert: boolean;
}

export interface NotificationItem {
  id: string;
  type: 'REMINDER' | 'AI_PROCESSING' | 'SHARE' | 'SYSTEM' | 'SECURITY';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardData {
  overview: {
    totalNotes: number;
    notesToday: number;
    pinnedCount: number;
    favoriteCount: number;
    archivedCount: number;
    voiceNotesCount: number;
    pendingReminders: number;
    unreadNotifications: number;
    aiTokensUsed: number;
    storageUsedBytes: number;
    storageQuotaBytes: number;
    recordingMinutesLast7Days: number;
  };
  weeklyActivity: { date: string; notes: number; recordings: number }[];
  monthlyActivity: { date: string; count: number }[];
  categoryAnalytics: { category: string; count: number }[];
  recentNotes: Note[];
  upcomingReminders: Reminder[];
}
