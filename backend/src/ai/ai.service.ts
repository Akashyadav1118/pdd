import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import OpenAI from 'openai';
import { PrismaService } from '../prisma/prisma.service';

export interface AiStructuredAnalysis {
  cleanedTranscript: string;
  title: string;
  shortSummary: string;
  detailedSummary: string;
  keyPoints: string[];
  actionItems: { text: string; completed: boolean; dueDate?: string }[];
  category: string;
  suggestedTags: string[];
  tokensUsed: number;
  provider: 'openai' | 'local-nlp-fallback';
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly openai: OpenAI | null = null;
  private readonly chatModel: string;
  private readonly whisperModel: string;
  private readonly embeddingModel: string;
  private readonly ttsModel: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY', '');
    if (apiKey && !apiKey.startsWith('sk-replace') && apiKey.length > 15) {
      this.openai = new OpenAI({ apiKey });
    }
    this.chatModel = this.configService.get<string>('OPENAI_CHAT_MODEL', 'gpt-4o-mini');
    this.whisperModel = this.configService.get<string>('OPENAI_WHISPER_MODEL', 'whisper-1');
    this.embeddingModel = this.configService.get<string>('OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small');
    this.ttsModel = this.configService.get<string>('OPENAI_TTS_MODEL', 'tts-1');
  }

  isOpenAiEnabled(): boolean {
    return this.openai !== null;
  }

  private async trackTokens(userId: string, tokens: number) {
    if (tokens > 0) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { aiTokensUsed: { increment: tokens } },
      });
    }
  }

  async transcribeAudioFile(
    userId: string,
    filePath: string,
    originalName: string,
    language?: string,
  ): Promise<{ transcript: string; provider: string }> {
    const isoLang = language && language !== 'auto' ? language.split('-')[0].toLowerCase() : undefined;
    if (this.openai) {
      try {
        const response = await this.openai.audio.transcriptions.create({
          file: fs.createReadStream(filePath),
          model: this.whisperModel,
          response_format: 'json',
          ...(isoLang ? { language: isoLang } : {}),
        });
        await this.trackTokens(userId, 250);
        return { transcript: response.text, provider: 'openai-whisper' };
      } catch (err) {
        this.logger.warn(`OpenAI Whisper call failed: ${(err as Error).message}`);
      }
    }

    // Deterministic non-blocking fallback when OPENAI_API_KEY is not configured in local dev
    const cleanBase = originalName.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
    return {
      transcript: `Voice recording "${cleanBase}" (${isoLang || 'auto-language'}) captured and queued for Whisper transcription. Configure OPENAI_API_KEY in .env to enable live OpenAI Whisper speech-to-text conversion.`,
      provider: 'local-fallback',
    };
  }

  async analyzeText(userId: string, rawText: string, language?: string): Promise<AiStructuredAnalysis> {
    if (!rawText || rawText.trim().length < 3) {
      throw new BadRequestException('Text is too short for AI analysis');
    }

    const langHint = language && language !== 'auto'
      ? `Respond in the same language as the input (target language hint: ${language}).`
      : 'Detect the language of the input text automatically and respond in that same language.';

    if (this.openai) {
      try {
        const completion = await this.openai.chat.completions.create({
          model: this.chatModel,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `You are a multilingual enterprise voice-note AI assistant supporting ALL world languages. ${langHint} Preserve EVERY word and full meaning spoken by the user without omitting details (do not translate unless requested). Given raw speech or note text in any language, return strict JSON with keys:
- cleanedTranscript (string, preserving every spoken word with proper punctuation)
- title (string, max 70 chars)
- shortSummary (string, 1-2 sentences)
- detailedSummary (string, concise paragraph)
- keyPoints (string[], 3-5 bullets)
- actionItems (array of { "text": string, "completed": false })
- category (one of: Work, Engineering, Design, Meeting, Personal, Research, Finance, Health, General)
- suggestedTags (string[], 2-5 lowercase tags)`,
            },
            { role: 'user', content: rawText.slice(0, 24000) },
          ],
        });

        const tokensUsed = completion.usage?.total_tokens || 350;
        await this.trackTokens(userId, tokensUsed);
        const parsed = JSON.parse(completion.choices[0]?.message?.content || '{}');

        return {
          cleanedTranscript: parsed.cleanedTranscript || rawText.trim(),
          title: parsed.title || this.deriveTitle(rawText),
          shortSummary: parsed.shortSummary || this.deriveShortSummary(rawText),
          detailedSummary: parsed.detailedSummary || rawText.trim(),
          keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
          actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
          category: parsed.category || this.detectCategoryHeuristic(rawText),
          suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags : [],
          tokensUsed,
          provider: 'openai',
        };
      } catch (err) {
        this.logger.warn(`OpenAI chat completion failed, using local NLP analyzer: ${(err as Error).message}`);
      }
    }

    // Structured local NLP analyzer fallback
    const cleaned = this.cleanupTextHeuristic(rawText);
    const sentences = cleaned
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const keyPoints = sentences.slice(0, 4);
    const actionItems = sentences
      .filter((s) => /\b(todo|action|need to|must|should|remind|schedule|follow up|review|send|deploy)\b/i.test(s))
      .slice(0, 5)
      .map((s) => ({ text: s, completed: false }));

    const category = this.detectCategoryHeuristic(cleaned);
    const suggestedTags = this.extractTagsHeuristic(cleaned, category);
    const estimatedTokens = Math.max(40, Math.ceil(cleaned.split(/\s+/).length * 1.4));
    await this.trackTokens(userId, estimatedTokens);

    return {
      cleanedTranscript: cleaned,
      title: this.deriveTitle(cleaned),
      shortSummary: this.deriveShortSummary(cleaned),
      detailedSummary:
        sentences.length > 2
          ? `${sentences.slice(0, 3).join(' ')} (${sentences.length} key statements captured.)`
          : cleaned,
      keyPoints: keyPoints.length ? keyPoints : [cleaned],
      actionItems,
      category,
      suggestedTags,
      tokensUsed: estimatedTokens,
      provider: 'local-nlp-fallback',
    };
  }

  async processAndSaveNote(userId: string, noteId: string, overrideText?: string, language?: string) {
    const note = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!note) throw new NotFoundException('Note not found');

    const textToAnalyze = overrideText || note.rawTranscript || note.content;
    const analysis = await this.analyzeText(userId, textToAnalyze, language);
    const embedding = await this.generateEmbedding(`${analysis.title} ${analysis.cleanedTranscript}`);

    const updated = await this.prisma.note.update({
      where: { id: note.id },
      data: {
        title: note.title === 'Untitled Voice Note' || !note.title ? analysis.title : note.title,
        cleanedTranscript: analysis.cleanedTranscript,
        shortSummary: analysis.shortSummary,
        detailedSummary: analysis.detailedSummary,
        keyPoints: analysis.keyPoints,
        actionItems: analysis.actionItems,
        category: analysis.category,
        embedding,
      },
      include: {
        folder: true,
        tags: { include: { tag: true } },
      },
    });

    // Ensure suggested tags exist and attach up to 3
    for (const tagName of analysis.suggestedTags.slice(0, 3)) {
      const normalized = tagName.toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!normalized) continue;
      const tag = await this.prisma.tag.upsert({
        where: { userId_name: { userId, name: normalized } },
        update: {},
        create: { userId, name: normalized, color: '#6366f1' },
      });
      await this.prisma.noteTag.upsert({
        where: { noteId_tagId: { noteId: note.id, tagId: tag.id } },
        update: {},
        create: { noteId: note.id, tagId: tag.id },
      });
    }

    await this.prisma.activityLog.create({
      data: {
        userId,
        action: 'AI_NOTE_PROCESSED',
        resource: 'note',
        resourceId: note.id,
        metadata: { provider: analysis.provider, tokensUsed: analysis.tokensUsed },
      },
    });

    return { note: updated, analysis };
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const input = text.trim().slice(0, 8000);
    if (!input) return [];

    if (this.openai) {
      try {
        const res = await this.openai.embeddings.create({
          model: this.embeddingModel,
          input,
        });
        return res.data[0]?.embedding || this.localEmbedding(input);
      } catch (err) {
        this.logger.warn(`Embedding API failed, using local semantic hash vector: ${(err as Error).message}`);
      }
    }

    return this.localEmbedding(input);
  }

  localEmbedding(text: string, dims = 64): number[] {
    const vec = new Array<number>(dims).fill(0);
    const words = text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 0);

    for (const word of words) {
      let h1 = 2166136261;
      for (let i = 0; i < word.length; i++) {
        h1 ^= word.charCodeAt(i);
        h1 = Math.imul(h1, 16777619);
      }
      const idx = Math.abs(h1) % dims;
      vec[idx] += 1;
    }

    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vec.map((v) => Number((v / norm).toFixed(5)));
  }

  cosineSimilarity(a: number[], b: number[]): number {
    if (!a?.length || !b?.length || a.length !== b.length) return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dot / denom;
  }

  async getNoteRecommendations(userId: string, noteId: string) {
    const source = await this.prisma.note.findFirst({
      where: { id: noteId, userId, deletedAt: null },
    });
    if (!source) throw new NotFoundException('Note not found');

    const sourceVec = Array.isArray(source.embedding)
      ? (source.embedding as number[])
      : await this.generateEmbedding(`${source.title} ${source.content}`);

    const candidates = await this.prisma.note.findMany({
      where: { userId, deletedAt: null, id: { not: noteId } },
      select: {
        id: true,
        title: true,
        shortSummary: true,
        category: true,
        embedding: true,
        updatedAt: true,
      },
      take: 100,
    });

    const scored = candidates
      .map((c) => {
        const vec = Array.isArray(c.embedding)
          ? (c.embedding as number[])
          : this.localEmbedding(`${c.title} ${c.shortSummary || ''}`);
        const score = this.cosineSimilarity(sourceVec, vec);
        return {
          id: c.id,
          title: c.title,
          shortSummary: c.shortSummary,
          category: c.category,
          similarityScore: Number(score.toFixed(4)),
          updatedAt: c.updatedAt,
        };
      })
      .sort((a, b) => b.similarityScore - a.similarityScore)
      .slice(0, 5);

    return scored;
  }

  async synthesizeSpeech(
    userId: string,
    opts: {
      noteId?: string;
      text?: string;
      target?: 'summary' | 'content';
      voice?: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';
      speed?: number;
    },
  ): Promise<{ audioBuffer: Buffer | null; text: string; voice: string; speed: number; provider: string }> {
    let textToRead = opts.text?.trim() || '';
    if (opts.noteId) {
      const note = await this.prisma.note.findFirst({
        where: { id: opts.noteId, userId, deletedAt: null },
      });
      if (!note) throw new NotFoundException('Note not found');
      textToRead =
        opts.target === 'summary'
          ? note.shortSummary || note.detailedSummary || note.content
          : note.content;
    }

    if (!textToRead) {
      throw new BadRequestException('No text available for text-to-speech synthesis');
    }

    const voice = opts.voice || 'alloy';
    const speed = opts.speed || 1.0;

    if (this.openai) {
      try {
        const mp3 = await this.openai.audio.speech.create({
          model: this.ttsModel,
          voice,
          speed,
          input: textToRead.slice(0, 4096),
        });
        const buffer = Buffer.from(await mp3.arrayBuffer());
        await this.trackTokens(userId, 150);
        return { audioBuffer: buffer, text: textToRead, voice, speed, provider: 'openai-tts' };
      } catch (err) {
        this.logger.warn(`OpenAI TTS failed: ${(err as Error).message}`);
      }
    }

    // Return metadata so client Web Speech Synthesis can speak natively if OpenAI key isn't set
    return {
      audioBuffer: null,
      text: textToRead.slice(0, 4096),
      voice,
      speed,
      provider: 'web-speech-fallback',
    };
  }

  async executeVoiceCommand(userId: string, commandText: string) {
    const raw = commandText.trim();
    const lower = raw.toLowerCase();

    let detectedIntent = 'UNKNOWN';
    const parameters: Record<string, any> = {};
    let executed = false;
    let resultMessage = 'Command logged; no automatic action matched.';

    if (/^(create|new|add|take)\s+(a\s+)?note/i.test(lower)) {
      detectedIntent = 'CREATE_NOTE';
      const body = raw.replace(/^(create|new|add|take)\s+(a\s+)?note\s*(about|titled|saying|:)?\s*/i, '').trim();
      parameters.content = body || raw;
      const note = await this.prisma.note.create({
        data: {
          userId,
          title: this.deriveTitle(parameters.content),
          content: parameters.content,
          category: this.detectCategoryHeuristic(parameters.content),
          sourceType: 'VOICE',
          wordCount: parameters.content.split(/\s+/).length,
          embedding: this.localEmbedding(parameters.content),
        },
      });
      executed = true;
      resultMessage = `Created note "${note.title}"`;
      parameters.noteId = note.id;
    } else if (/remind(er)?/i.test(lower)) {
      detectedIntent = 'CREATE_REMINDER';
      const title = raw.replace(/^.*?(remind me to|create a reminder to|set a reminder to|reminder:?)\s*/i, '').trim() || raw;
      const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const reminder = await this.prisma.reminder.create({
        data: { userId, title: title.slice(0, 120), dueAt },
      });
      executed = true;
      resultMessage = `Scheduled reminder "${reminder.title}" for tomorrow`;
      parameters.reminderId = reminder.id;
    } else if (/^(search|find|show)\s+/i.test(lower)) {
      detectedIntent = 'SEARCH_NOTES';
      const query = raw.replace(/^(search|find|show)\s+(notes\s+)?(for|about|matching)?\s*/i, '').trim();
      parameters.query = query;
      const matches = await this.prisma.note.findMany({
        where: {
          userId,
          deletedAt: null,
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { content: { contains: query, mode: 'insensitive' } },
          ],
        },
        select: { id: true, title: true },
        take: 5,
      });
      executed = true;
      resultMessage = `Found ${matches.length} matching note(s) for "${query}"`;
      parameters.matches = matches;
    } else if (/summar(ize|y)/i.test(lower)) {
      detectedIntent = 'SUMMARIZE_LATEST';
      const latest = await this.prisma.note.findFirst({
        where: { userId, deletedAt: null },
        orderBy: { updatedAt: 'desc' },
      });
      if (latest) {
        const analysis = await this.analyzeText(userId, latest.content);
        await this.prisma.note.update({
          where: { id: latest.id },
          data: { shortSummary: analysis.shortSummary, detailedSummary: analysis.detailedSummary },
        });
        executed = true;
        resultMessage = `Summarized "${latest.title}": ${analysis.shortSummary}`;
        parameters.noteId = latest.id;
      }
    }

    const record = await this.prisma.voiceCommandHistory.create({
      data: { userId, rawText: raw, detectedIntent, parameters, executed, resultMessage },
    });

    return record;
  }

  async getVoiceCommandHistory(userId: string) {
    return this.prisma.voiceCommandHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }

  private cleanupTextHeuristic(text: string): string {
    // Preserve every word the user spoke across all languages; only normalize spacing.
    return text.replace(/\s{2,}/g, ' ').trim();
  }

  private deriveTitle(text: string): string {
    const firstSentence = text.split(/[.!?\n]/)[0]?.trim() || 'Voice Note';
    return firstSentence.length > 65 ? `${firstSentence.slice(0, 62)}...` : firstSentence;
  }

  private deriveShortSummary(text: string): string {
    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    const summary = sentences.slice(0, 2).join(' ');
    return summary.length > 220 ? `${summary.slice(0, 217)}...` : summary;
  }

  private detectCategoryHeuristic(text: string): string {
    const lower = text.toLowerCase();
    if (/\b(api|code|bug|deploy|docker|prisma|architecture|database|server)\b/.test(lower)) return 'Engineering';
    if (/\b(meeting|standup|sync|agenda|client|stakeholder|sprint)\b/.test(lower)) return 'Meeting';
    if (/\b(ui|ux|design|figma|waveform|color|layout|accessibility)\b/.test(lower)) return 'Design';
    if (/\b(roadmap|launch|kpi|revenue|q1|q2|q3|q4|strategy)\b/.test(lower)) return 'Work';
    if (/\b(research|paper|experiment|benchmark|hypothesis)\b/.test(lower)) return 'Research';
    return 'General';
  }

  private extractTagsHeuristic(text: string, category: string): string[] {
    const tags = new Set<string>([category.toLowerCase()]);
    const keywords = ['meeting', 'roadmap', 'security', 'voice', 'reminder', 'sprint', 'architecture', 'launch'];
    const lower = text.toLowerCase();
    for (const kw of keywords) {
      if (lower.includes(kw)) tags.add(kw);
    }
    return Array.from(tags).slice(0, 4);
  }
}
