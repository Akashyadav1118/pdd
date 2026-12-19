import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { AiService } from './ai.service';
import { ProcessTextAiDto, SummarizeNoteDto, TextToSpeechDto, VoiceCommandDto } from './dto/ai.dto';

@ApiTags('AI')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('analyze')
  @ApiOperation({ summary: 'Clean transcript, generate title, summaries, key points, action items, category, and tags' })
  analyze(@CurrentUser('id') userId: string, @Body() dto: ProcessTextAiDto) {
    if (dto.noteId) {
      return this.aiService.processAndSaveNote(userId, dto.noteId, dto.text, dto.language);
    }
    return this.aiService.analyzeText(userId, dto.text, dto.language);
  }

  @Post('summarize')
  @ApiOperation({ summary: 'Summarize a note or arbitrary text' })
  async summarize(@CurrentUser('id') userId: string, @Body() dto: SummarizeNoteDto) {
    if (dto.noteId) {
      return this.aiService.processAndSaveNote(userId, dto.noteId, dto.content, dto.language);
    }
    return this.aiService.analyzeText(userId, dto.content || '', dto.language);
  }

  @Post('notes/:noteId/process')
  @ApiOperation({ summary: 'Run full AI enrichment pipeline on an existing note' })
  processNote(@CurrentUser('id') userId: string, @Param('noteId') noteId: string) {
    return this.aiService.processAndSaveNote(userId, noteId);
  }

  @Get('notes/:noteId/recommendations')
  @ApiOperation({ summary: 'Get AI-recommended semantically similar notes' })
  recommendations(@CurrentUser('id') userId: string, @Param('noteId') noteId: string) {
    return this.aiService.getNoteRecommendations(userId, noteId);
  }

  @Post('tts')
  @ApiOperation({ summary: 'Convert note content or summary into speech (MP3 or Web Speech fallback metadata)' })
  async textToSpeech(
    @CurrentUser('id') userId: string,
    @Body() dto: TextToSpeechDto,
    @Res() res: Response,
  ) {
    const result = await this.aiService.synthesizeSpeech(userId, dto);
    if (result.audioBuffer) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Disposition', 'inline; filename="speech.mp3"');
      return res.send(result.audioBuffer);
    }
    return res.json({
      provider: result.provider,
      text: result.text,
      voice: result.voice,
      speed: result.speed,
    });
  }

  @Post('voice-command')
  @ApiOperation({ summary: 'Recognize and execute a natural-language voice command' })
  voiceCommand(@CurrentUser('id') userId: string, @Body() dto: VoiceCommandDto) {
    return this.aiService.executeVoiceCommand(userId, dto.commandText);
  }

  @Get('voice-commands')
  @ApiOperation({ summary: 'List recent voice command history' })
  voiceCommandHistory(@CurrentUser('id') userId: string) {
    return this.aiService.getVoiceCommandHistory(userId);
  }
}
