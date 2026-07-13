import { Module } from '@nestjs/common';
import { ChatGateway } from './events-gateway';
import { ChatsModule } from 'src/chats/chats.module';

@Module({
  imports: [ChatsModule],
  providers: [ChatGateway],
})
export class EventsModule {}
