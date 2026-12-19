import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { AudioFormat, AudioProcessingStatus, NotificationType } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { Readable } from 'stream';
import { v4 as uuidv4 } from 'uuid';
import { AiService } from '../ai/ai.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const MIME_TO_FORMAT: Record<string, AudioFormat> = {
  'audio/mpeg': AudioFormat.MP3,
  'audio/mp3': AudioFormat.MP3,
  'audio/wav': AudioFormat.WAV,
  'audio/x-wav': AudioFormat.WAV,
  'audio/wave': AudioFormat.WAV,
  'audio/ogg': AudioFormat.OGG,
  'audio/webm': AudioFormat.OGG,
  'audio/mp4': AudioFormat.M4A,
  'audio/m4a': AudioFormat.M4A,
  'audio/x-m4a': AudioFormat.M4A,
  'audio/aac': AudioFormat.M4A,
  'audio/x-caf': AudioFormat.M4A,
  'audio/3gpp': AudioFormat.M4A,
  'audio/amr': AudioFormat.M4A,
};

const EXT_TO_FORMAT: Record<string, AudioFormat> = {
  '.mp3': AudioFormat.MP3,
  '.wav': AudioFormat.WAV,
  '.ogg': AudioFormat.OGG,
  '.webm': AudioFormat.OGG,
  '.m4a': AudioFormat.M4A,
  '.mp4': AudioFormat.M4A,
  '.aac': AudioFormat.M4A,
  '.caf': AudioFormat.M4A,
  '.3gp': AudioFormat.M4A,
};

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);
  private readonly localUploadDir = path.resolve(process.cwd(), 'uploads', 'audio');
  private readonly s3Client: S3Client | null = null;
  private readonly s3Bucket: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
    private readonly notifications: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {
    fs.mkdirSync(this.localUploadDir, { recursive: true });
    this.s3Bucket = this.configService.get<string>('S3_BUCKET', 'voice-assistant-audio');
    const accessKey = this.configService.get<string>('S3_ACCESS_KEY');
    const secretKey = this.configService.get<string>('S3_SECRET_KEY');
    const endpoint = this.configService.get<string>('S3_ENDPOINT');

    if (accessKey && secretKey && endpoint && !endpoint.includes('replace')) {
      this.s3Client = new S3Client({
        region: this.configService.get<string>('S3_REGION', 'us-east-1'),
        endpoint,
        forcePathStyle: this.configService.get<string>('S3_FORCE_PATH_STYLE') === 'true',
        credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
      });
    }
  }

  private resolveAudioFormat(file: Express.Multer.File): AudioFormat {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const format = MIME_TO_FORMAT[file.mimetype] || EXT_TO_FORMAT[ext];
    if (!format) {
      throw new BadRequestException(
        'Unsupported audio format. Allowed formats: MP3, WAV, OGG, M4A (or browser WebM audio)',
      );
    }
    return format;
  }

  async uploadAndProcess(
    userId: string,
    file: Express.Multer.File,
    opts: {
      noteId?: string;
      durationSeconds?: number;
      waveformPeaks?: number[];
      autoTranscribe?: boolean;
      folderId?: string;
      liveTranscript?: string;
      language?: string;
    },
  ) {
    if (!file) {
      throw new BadRequestException('Audio file is required');
    }

    const maxBytes = this.configService.get<number>('MAX_AUDIO_FILE_SIZE_MB', 50) * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException('Audio file exceeds maximum allowed size');
    }

    const format = this.resolveAudioFormat(file);
    const safeExt = path.extname(file.originalname || '').replace(/[^a-zA-Z0-9.]/g, '') || '.mp3';
    const fileId = uuidv4();
    const storageKey = `audio/${userId}/${fileId}${safeExt}`;
    const localFilePath = path.join(this.localUploadDir, `${fileId}${safeExt}`);

    await fs.promises.writeFile(localFilePath, file.buffer);

    // Attempt S3 upload when configured, keeping local copy for Whisper stream
    if (this.s3Client) {
      try {
        await this.s3Client.send(
          new PutObjectCommand({
            Bucket: this.s3Bucket,
            Key: storageKey,
            Body: file.buffer,
            ContentType: file.mimetype,
          }),
        );
      } catch (err) {
        this.logger.warn(`S3 upload unavailable, stored locally (${(err as Error).message})`);
      }
    }

    const audioRecord = await this.prisma.audioFile.create({
      data: {
        id: fileId,
        userId,
        noteId: opts.noteId || null,
        originalName: path.basename(file.originalname || `recording${safeExt}`),
        storageKey,
        storageUrl: `/api/voice/files/${fileId}/stream`,
        mimeType: file.mimetype || 'audio/mpeg',
        format,
        sizeBytes: file.size,
        durationSeconds: Number(opts.durationSeconds || 0),
        waveformPeaks: opts.waveformPeaks || [0.25, 0.55, 0.85, 0.45, 0.7, 0.6, 0.35],
        processingStatus: AudioProcessingStatus.UPLOADED,
      },
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: { storageUsedBytes: { increment: file.size } },
    });

    this.gateway.emitToUser(userId, 'audio:status', {
      audioId: audioRecord.id,
      status: AudioProcessingStatus.UPLOADED,
    });

    if (opts.autoTranscribe !== false) {
      return this.processAudioPipeline(
        userId,
        audioRecord.id,
        localFilePath,
        opts.folderId,
        opts.liveTranscript,
        opts.language,
      );
    }

    return { audioFile: audioRecord, note: null };
  }

  async processAudioPipeline(
    userId: string,
    audioId: string,
    localFilePath?: string,
    folderId?: string,
    liveTranscript?: string,
    language?: string,
  ) {
    const audio = await this.prisma.audioFile.findFirst({
      where: { id: audioId, userId, deletedAt: null },
    });
    if (!audio) throw new NotFoundException('Audio file not found');

    try {
      await this.prisma.audioFile.update({
        where: { id: audioId },
        data: { processingStatus: AudioProcessingStatus.TRANSCRIBING },
      });
      this.gateway.emitToUser(userId, 'audio:status', {
        audioId,
        status: AudioProcessingStatus.TRANSCRIBING,
      });

      const resolvedPath =
        localFilePath || path.join(this.localUploadDir, path.basename(audio.storageKey));

      let transcript = liveTranscript?.trim() || '';
      if (fs.existsSync(resolvedPath) && (this.aiService.isOpenAiEnabled() || !transcript)) {
        const stt = await this.aiService.transcribeAudioFile(
          userId,
          resolvedPath,
          audio.originalName,
          language,
        );
        if (stt.provider === 'openai-whisper' && stt.transcript?.trim()) {
          transcript = stt.transcript.trim();
        } else if (!transcript) {
          transcript = stt.transcript;
        }
      }

      if (!transcript) {
        transcript = `Audio note (${audio.originalName}) recorded on ${new Date().toISOString()}.`;
      }

      await this.prisma.audioFile.update({
        where: { id: audioId },
        data: {
          processingStatus: AudioProcessingStatus.SUMMARIZING,
          transcriptText: transcript,
        },
      });
      this.gateway.emitToUser(userId, 'audio:status', {
        audioId,
        status: AudioProcessingStatus.SUMMARIZING,
      });

      const analysis = await this.aiService.analyzeText(userId, transcript, language);
      const embedding = await this.aiService.generateEmbedding(
        `${analysis.title} ${analysis.cleanedTranscript}`,
      );

      let noteId = audio.noteId;
      if (noteId) {
        await this.prisma.note.update({
          where: { id: noteId },
          data: {
            rawTranscript: transcript,
            cleanedTranscript: analysis.cleanedTranscript,
            shortSummary: analysis.shortSummary,
            detailedSummary: analysis.detailedSummary,
            keyPoints: analysis.keyPoints,
            actionItems: analysis.actionItems,
            category: analysis.category,
            embedding,
          },
        });
      } else {
        const note = await this.prisma.note.create({
          data: {
            userId,
            folderId: folderId || null,
            title: analysis.title,
            content: analysis.cleanedTranscript,
            rawTranscript: transcript,
            cleanedTranscript: analysis.cleanedTranscript,
            shortSummary: analysis.shortSummary,
            detailedSummary: analysis.detailedSummary,
            keyPoints: analysis.keyPoints,
            actionItems: analysis.actionItems,
            category: analysis.category,
            embedding,
            wordCount: analysis.cleanedTranscript.split(/\s+/).filter(Boolean).length,
            sourceType: 'VOICE',
          },
        });
        noteId = note.id;
      }

      const updatedAudio = await this.prisma.audioFile.update({
        where: { id: audioId },
        data: {
          noteId,
          processingStatus: AudioProcessingStatus.COMPLETED,
          transcriptText: analysis.cleanedTranscript,
        },
      });

      const note = await this.prisma.note.findUnique({
        where: { id: noteId },
        include: { folder: true, tags: { include: { tag: true } }, audioFiles: true },
      });

      this.gateway.emitToUser(userId, 'audio:status', {
        audioId,
        noteId,
        status: AudioProcessingStatus.COMPLETED,
      });

      await this.notifications.createAndPush({
        userId,
        type: NotificationType.AI_PROCESSING,
        title: 'Voice Note Processed',
        message: `"${note?.title || audio.originalName}" has been transcribed and summarized.`,
        metadata: { noteId, audioId },
      });

      return { audioFile: updatedAudio, note };
    } catch (err) {
      await this.prisma.audioFile.update({
        where: { id: audioId },
        data: {
          processingStatus: AudioProcessingStatus.FAILED,
          errorMessage: (err as Error).message,
        },
      });
      throw err;
    }
  }

  async listAudioFiles(userId: string) {
    return this.prisma.audioFile.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { note: { select: { id: true, title: true } } },
    });
  }

  async getAudioFileStream(userId: string, id: string): Promise<{
    stream: Readable;
    mimeType: string;
    originalName: string;
    sizeBytes: number;
  }> {
    const audio = await this.prisma.audioFile.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!audio) throw new NotFoundException('Audio file not found');

    const localPath = path.join(this.localUploadDir, path.basename(audio.storageKey));
    if (fs.existsSync(localPath)) {
      return {
        stream: fs.createReadStream(localPath),
        mimeType: audio.mimeType,
        originalName: audio.originalName,
        sizeBytes: audio.sizeBytes,
      };
    }

    if (this.s3Client) {
      try {
        const res = await this.s3Client.send(
          new GetObjectCommand({ Bucket: this.s3Bucket, Key: audio.storageKey }),
        );
        if (res.Body) {
          return {
            stream: res.Body as Readable,
            mimeType: audio.mimeType,
            originalName: audio.originalName,
            sizeBytes: audio.sizeBytes,
          };
        }
      } catch (err) {
        this.logger.warn(`S3 read failed: ${(err as Error).message}`);
      }
    }

    throw new NotFoundException('Audio file binary not found in storage');
  }
}
