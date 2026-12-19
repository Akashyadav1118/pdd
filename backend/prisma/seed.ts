import {
  PrismaClient,
  UserRole,
  UserStatus,
  SubscriptionPlan,
  SubscriptionStatus,
  ReminderFrequency,
  ReminderStatus,
  NotificationType,
  AudioFormat,
  AudioProcessingStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function deterministicEmbedding(seedText: string): number[] {
  const dims = 64;
  const vec: number[] = [];
  for (let i = 0; i < dims; i++) {
    let hash = 0;
    for (let j = 0; j < seedText.length; j++) {
      hash = (hash * 31 + seedText.charCodeAt(j) + i * 17) % 10000;
    }
    vec.push(Number(((hash / 5000) - 1).toFixed(4)));
  }
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(4)));
}

async function main() {
  console.log('Seeding Smart Voice Assistant database...');

  const demoPassword = process.env.TEST_USER_PASSWORD || 'DemoUser@123!';
  const adminPassword = process.env.TEST_ADMIN_PASSWORD || 'AdminUser@123!';
  const demoHash = await bcrypt.hash(demoPassword, 12);
  const adminHash = await bcrypt.hash(adminPassword, 12);

  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@voiceflow.ai' },
    update: {},
    create: {
      email: 'demo@voiceflow.ai',
      name: 'Alex Morgan',
      passwordHash: demoHash,
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      preferredTheme: 'light',
      preferredTtsVoice: 'alloy',
      preferredTtsSpeed: 1.0,
      aiTokensUsed: 14250,
      storageUsedBytes: BigInt(4820480),
    },
  });

  const premiumUser = await prisma.user.upsert({
    where: { email: 'premium@voiceflow.ai' },
    update: {},
    create: {
      email: 'premium@voiceflow.ai',
      name: 'Sophia Chen',
      passwordHash: demoHash,
      role: UserRole.PREMIUM,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      preferredTheme: 'dark',
      preferredTtsVoice: 'nova',
      preferredTtsSpeed: 1.15,
      aiTokensUsed: 58400,
      storageUsedBytes: BigInt(28400120),
      storageQuotaBytes: BigInt(10737418240),
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@voiceflow.ai' },
    update: {},
    create: {
      email: 'admin@voiceflow.ai',
      name: 'Jordan Patel (Admin)',
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      preferredTheme: 'dark',
      aiTokensUsed: 9800,
      storageQuotaBytes: BigInt(53687091200),
    },
  });

  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await prisma.subscription.createMany({
    data: [
      {
        userId: demoUser.id,
        plan: SubscriptionPlan.FREE,
        status: SubscriptionStatus.ACTIVE,
        monthlyAiTokenLimit: 100000,
        monthlyAudioMinutes: 60,
        currentPeriodEnd: nextMonth,
      },
      {
        userId: premiumUser.id,
        plan: SubscriptionPlan.PREMIUM_MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        monthlyAiTokenLimit: 2000000,
        monthlyAudioMinutes: 1200,
        currentPeriodEnd: nextMonth,
      },
      {
        userId: adminUser.id,
        plan: SubscriptionPlan.ENTERPRISE,
        status: SubscriptionStatus.ACTIVE,
        monthlyAiTokenLimit: 10000000,
        monthlyAudioMinutes: 10000,
        currentPeriodEnd: nextMonth,
      },
    ],
    skipDuplicates: true,
  });

  const existingFolders = await prisma.folder.findMany({ where: { userId: demoUser.id } });
  const folderWork =
    existingFolders.find((f) => f.name === 'Product Strategy') ||
    (await prisma.folder.create({
      data: {
        userId: demoUser.id,
        name: 'Product Strategy',
        description: 'Roadmaps, product reviews, and architecture syncs',
        color: '#6366f1',
        icon: 'briefcase',
      },
    }));

  const folderResearch =
    existingFolders.find((f) => f.name === 'AI Research') ||
    (await prisma.folder.create({
      data: {
        userId: demoUser.id,
        name: 'AI Research',
        description: 'Voice UX experiments, Whisper benchmarks, RAG notes',
        color: '#10b981',
        icon: 'sparkles',
      },
    }));

  const folderPersonal =
    existingFolders.find((f) => f.name === 'Personal Ideas') ||
    (await prisma.folder.create({
      data: {
        userId: demoUser.id,
        name: 'Personal Ideas',
        description: 'Quick voice memos and weekend reading lists',
        color: '#f59e0b',
        icon: 'lightbulb',
      },
    }));

  const tagNames = [
    { name: 'meeting', color: '#3b82f6' },
    { name: 'action-items', color: '#ef4444' },
    { name: 'architecture', color: '#8b5cf6' },
    { name: 'voice-memo', color: '#10b981' },
    { name: 'q4-goals', color: '#f59e0b' },
  ];

  const tags: { id: string }[] = [];
  for (const t of tagNames) {
    tags.push(
      await prisma.tag.upsert({
        where: { userId_name: { userId: demoUser.id, name: t.name } },
        update: {},
        create: { userId: demoUser.id, name: t.name, color: t.color },
      }),
    );
  }

  const seedNotes = [
    {
      folderId: folderWork.id,
      title: 'Q4 Voice Platform Launch Readiness Review',
      content:
        'Reviewed latency targets for Whisper transcription pipeline. Target p95 under 1.8s for 30-second clips. Finalized S3 presigned upload security policies and JWT refresh token rotation checks prior to beta rollout.',
      rawTranscript:
        'uh okay so today we reviewed latency targets for whisper transcription pipeline target p95 under one point eight seconds for thirty second clips and finalized s3 presigned upload security policies',
      cleanedTranscript:
        'Today we reviewed the latency targets for the Whisper transcription pipeline, aiming for p95 under 1.8 seconds for 30-second clips, and finalized S3 presigned upload security policies.',
      shortSummary:
        'Aligned on <1.8s p95 Whisper transcription latency and finalized upload & JWT security controls for Q4 beta.',
      detailedSummary:
        'The engineering team validated end-to-end latency budgets for real-time voice note ingestion, confirmed S3 storage encryption and MIME validation, and verified JWT refresh token rotation ahead of the Q4 beta milestone.',
      keyPoints: [
        'Whisper transcription p95 latency target set at <1.8s',
        'S3 presigned upload and magic-byte validation verified',
        'JWT refresh token rotation enabled for all sessions',
      ],
      actionItems: [
        { text: 'Run 100-VU k6 baseline load test on staging', completed: false, dueDate: '2026-12-14' },
        { text: 'Publish security review report to CI artifacts', completed: true },
      ],
      category: 'Work',
      isPinned: true,
      isFavorite: true,
      sourceType: 'VOICE',
      tagIndices: [0, 1, 4],
    },
    {
      folderId: folderResearch.id,
      title: 'Semantic Search & Embedding Benchmark Notes',
      content:
        'Evaluated cosine similarity thresholds for natural language queries across 5,000 voice transcripts. Combining keyword BM25 pre-filtering with vector cosine ranking improved top-3 recall by 24%.',
      shortSummary:
        'Hybrid keyword + vector similarity search improved top-3 note recall by 24% in benchmarks.',
      detailedSummary:
        'Benchmarked hybrid semantic retrieval combining PostgreSQL full-text matching with 1536-dim OpenAI embeddings. Adding folder and tag metadata boosts precision for multi-topic voice journals.',
      keyPoints: [
        'Hybrid keyword + embedding search boosts top-3 recall by 24%',
        'Cosine threshold 0.72 minimizes false-positive recommendations',
      ],
      actionItems: [
        { text: 'Add natural-language date filter parsing', completed: false, dueDate: '2026-12-16' },
      ],
      category: 'Engineering',
      isPinned: false,
      isFavorite: true,
      sourceType: 'TEXT',
      tagIndices: [2],
    },
    {
      folderId: folderPersonal.id,
      title: 'Morning Walk Voice Memo — Accessibility Improvements',
      content:
        'Add keyboard shortcuts for starting and pausing voice capture (Ctrl+Shift+R), high-contrast waveform indicators, and ARIA live announcements when AI summaries complete.',
      rawTranscript:
        'remind me to add keyboard shortcuts for starting and pausing voice capture and aria live announcements when ai summaries finish',
      cleanedTranscript:
        'Remind me to add keyboard shortcuts for starting and pausing voice capture, along with ARIA live announcements when AI summaries finish.',
      shortSummary:
        'Accessibility ideas: Ctrl+Shift+R voice hotkey, high-contrast waveform, and ARIA live announcements.',
      keyPoints: [
        'Keyboard hotkey Ctrl+Shift+R for recording toggle',
        'ARIA live region for transcription and summary completion',
      ],
      actionItems: [
        { text: 'Verify WCAG AA contrast in dark and light themes', completed: false },
      ],
      category: 'Design',
      isPinned: false,
      isFavorite: false,
      sourceType: 'VOICE',
      tagIndices: [3, 1],
    },
  ];

  const createdNotes: { id: string }[] = [];
  for (const item of seedNotes) {
    const note = await prisma.note.create({
      data: {
        userId: demoUser.id,
        folderId: item.folderId,
        title: item.title,
        content: item.content,
        rawTranscript: item.rawTranscript,
        cleanedTranscript: item.cleanedTranscript,
        shortSummary: item.shortSummary,
        detailedSummary: item.detailedSummary,
        keyPoints: item.keyPoints,
        actionItems: item.actionItems,
        category: item.category,
        embedding: deterministicEmbedding(`${item.title} ${item.content}`),
        isPinned: item.isPinned,
        isFavorite: item.isFavorite,
        wordCount: item.content.split(/\s+/).length,
        sourceType: item.sourceType,
        tags: {
          create: item.tagIndices.map((idx) => ({ tagId: tags[idx].id })),
        },
      },
    });
    createdNotes.push(note);
  }

  await prisma.audioFile.create({
    data: {
      userId: demoUser.id,
      noteId: createdNotes[0].id,
      originalName: 'q4-launch-review.mp3',
      storageKey: `audio/${demoUser.id}/seed-q4-launch-review.mp3`,
      storageUrl: '/api/voice/files/seed/stream',
      mimeType: 'audio/mpeg',
      format: AudioFormat.MP3,
      sizeBytes: 1245184,
      durationSeconds: 78.4,
      waveformPeaks: [0.2, 0.45, 0.8, 0.65, 0.9, 0.55, 0.7, 0.4, 0.85, 0.6, 0.35, 0.5],
      processingStatus: AudioProcessingStatus.COMPLETED,
      transcriptText: seedNotes[0].cleanedTranscript,
    },
  });

  await prisma.reminder.createMany({
    data: [
      {
        userId: demoUser.id,
        noteId: createdNotes[0].id,
        title: 'Run Q4 Load Test & Security Review',
        description: 'Execute k6 100-VU baseline test and verify findings report.',
        dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        frequency: ReminderFrequency.ONCE,
        status: ReminderStatus.PENDING,
        emailAlert: true,
        inAppAlert: true,
      },
      {
        userId: demoUser.id,
        noteId: createdNotes[1].id,
        title: 'Weekly Voice Note Digest Review',
        description: 'Review weekly AI action items and archive completed notes.',
        dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        frequency: ReminderFrequency.WEEKLY,
        status: ReminderStatus.PENDING,
        emailAlert: false,
        inAppAlert: true,
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: demoUser.id,
        type: NotificationType.AI_PROCESSING,
        title: 'AI Summary Ready',
        message: 'Your voice note "Q4 Voice Platform Launch Readiness Review" was transcribed and summarized.',
        isRead: false,
      },
      {
        userId: demoUser.id,
        type: NotificationType.REMINDER,
        title: 'Upcoming Reminder',
        message: 'Run Q4 Load Test & Security Review is due in 2 days.',
        isRead: false,
      },
    ],
  });

  await prisma.voiceCommandHistory.create({
    data: {
      userId: demoUser.id,
      rawText: 'Summarize my pinned product notes and create a reminder for Friday',
      detectedIntent: 'SUMMARIZE_AND_REMIND',
      parameters: { filter: 'pinned', dueDay: 'Friday' },
      executed: true,
      resultMessage: 'Generated summary for 1 pinned note and scheduled reminder.',
    },
  });

  await prisma.activityLog.createMany({
    data: [
      {
        userId: demoUser.id,
        action: 'USER_LOGIN',
        resource: 'auth',
        ipAddress: '127.0.0.1',
      },
      {
        userId: demoUser.id,
        action: 'NOTE_CREATED',
        resource: 'note',
        resourceId: createdNotes[0].id,
      },
      {
        userId: adminUser.id,
        action: 'SYSTEM_SEEDED',
        resource: 'system',
      },
    ],
  });

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
