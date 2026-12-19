import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ProcessTextAiDto {
  @ApiProperty({ example: 'um so today we decided to launch the beta on friday and assign QA to Sarah' })
  @IsString()
  @MinLength(3)
  @MaxLength(50000)
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  noteId?: string;

  @ApiPropertyOptional({ example: 'en', description: 'ISO-639-1 language code or auto' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  language?: string;
}

export class SummarizeNoteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  noteId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50000)
  content?: string;

  @ApiPropertyOptional({ enum: ['short', 'detailed', 'both'], default: 'both' })
  @IsOptional()
  @IsIn(['short', 'detailed', 'both'])
  mode?: 'short' | 'detailed' | 'both';

  @ApiPropertyOptional({ example: 'en' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  language?: string;
}

export class TextToSpeechDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  noteId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  text?: string;

  @ApiPropertyOptional({ enum: ['summary', 'content'], default: 'content' })
  @IsOptional()
  @IsIn(['summary', 'content'])
  target?: 'summary' | 'content';

  @ApiPropertyOptional({ enum: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'], default: 'alloy' })
  @IsOptional()
  @IsIn(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'])
  voice?: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';

  @ApiPropertyOptional({ minimum: 0.5, maximum: 2.0, default: 1.0 })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(2.0)
  speed?: number;

  @ApiPropertyOptional({ example: 'en-US' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  language?: string;
}

export class VoiceCommandDto {
  @ApiProperty({ example: 'Create a reminder to review sprint notes tomorrow' })
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  commandText: string;
}
