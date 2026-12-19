import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import * as multer from 'multer';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { VoiceService } from './voice.service';

@ApiTags('Voice')
@ApiBearerAuth()
@Controller('voice')
export class VoiceController {
  constructor(private readonly voiceService: VoiceService) {}

  @Get('files')
  @ApiOperation({ summary: 'List uploaded/recorded audio files for current user' })
  listFiles(@CurrentUser('id') userId: string) {
    return this.voiceService.listAudioFiles(userId);
  }

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload voice recording (MP3, WAV, OGG, M4A) and run STT + AI note pipeline' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 52 * 1024 * 1024 },
    }),
  )
  upload(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body()
    body: {
      noteId?: string;
      durationSeconds?: string;
      waveformPeaks?: string;
      autoTranscribe?: string;
      folderId?: string;
      liveTranscript?: string;
      language?: string;
    },
  ) {
    let parsedPeaks: number[] | undefined;
    if (body?.waveformPeaks) {
      try {
        parsedPeaks = JSON.parse(body.waveformPeaks);
      } catch {
        parsedPeaks = undefined;
      }
    }

    return this.voiceService.uploadAndProcess(userId, file, {
      noteId: body?.noteId || undefined,
      folderId: body?.folderId || undefined,
      durationSeconds: body?.durationSeconds ? Number(body.durationSeconds) : 0,
      waveformPeaks: parsedPeaks,
      autoTranscribe: body?.autoTranscribe !== 'false',
      liveTranscript: body?.liveTranscript,
      language: body?.language,
    });
  }

  @Post('files/:id/transcribe')
  @ApiOperation({ summary: 'Trigger or re-run transcription & AI summarization for an uploaded audio file' })
  transcribe(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.voiceService.processAudioPipeline(userId, id);
  }

  @Get('files/:id/stream')
  @ApiOperation({ summary: 'Stream an audio file for playback' })
  async stream(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const file = await this.voiceService.getAudioFileStream(userId, id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(file.sizeBytes));
    res.setHeader('Content-Disposition', `inline; filename="${file.originalName}"`);
    file.stream.pipe(res);
  }
}
