import { Module } from '@nestjs/common';
import { MailerService } from '../common/services/mailer.service';
import { RemindersController } from './reminders.controller';
import { RemindersService } from './reminders.service';

@Module({
  controllers: [RemindersController],
  providers: [RemindersService, MailerService],
  exports: [RemindersService],
})
export class RemindersModule {}
