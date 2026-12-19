import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AiService', () => {
  let service: AiService;
  const prismaMock = {
    user: { update: jest.fn().mockResolvedValue({}) },
    note: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    tag: { upsert: jest.fn() },
    noteTag: { upsert: jest.fn() },
    activityLog: { create: jest.fn() },
    reminder: { create: jest.fn() },
    voiceCommandHistory: { create: jest.fn(), findMany: jest.fn() },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: ConfigService,
          useValue: { get: (_key: string, def?: any) => def ?? '' },
        },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
  });

  it('should preserve every spoken word and generate title, summary, category, and action items', async () => {
    const input =
      'today we reviewed the database architecture and we need to deploy the staging server before Friday';
    const result = await service.analyzeText('user-1', input);
    expect(result.cleanedTranscript).toBe(input);
    expect(result.title.length).toBeGreaterThan(5);
    expect(result.shortSummary.length).toBeGreaterThan(5);
    expect(result.category).toBe('Engineering');
    expect(result.actionItems.length).toBeGreaterThanOrEqual(1);
  });

  it('should compute cosine similarity accurately for ASCII and multilingual Unicode embeddings', () => {
    const vecA = service.localEmbedding('voice assistant architecture security');
    const vecB = service.localEmbedding('voice assistant architecture security');
    const vecC = service.localEmbedding('grocery shopping list bananas');
    expect(service.cosineSimilarity(vecA, vecB)).toBeCloseTo(1, 3);
    expect(service.cosineSimilarity(vecA, vecC)).toBeLessThan(0.5);

    const hiA = service.localEmbedding('आज की मीटिंग में सुरक्षा और नोट्स पर चर्चा हुई');
    const hiB = service.localEmbedding('आज की मीटिंग में सुरक्षा और नोट्स पर चर्चा हुई');
    expect(service.cosineSimilarity(hiA, hiB)).toBeCloseTo(1, 3);
  });
});
