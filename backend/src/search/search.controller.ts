import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/auth.decorators';
import { SearchNotesDto, SearchService } from './search.service';

@ApiTags('Search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Search notes by keyword, folder, tag, category, dates, or semantic similarity' })
  search(@CurrentUser('id') userId: string, @Query() query: SearchNotesDto) {
    return this.searchService.search(userId, query);
  }
}
