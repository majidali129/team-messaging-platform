import { Module } from '@nestjs/common';
import { ChatGateway } from './events-gateway';
import { ChatsModule } from 'src/chats/chats.module';
import { WorkspacesModule } from 'src/workspaces/workspaces.module';

@Module({
  imports: [ChatsModule, WorkspacesModule],
  providers: [ChatGateway],
})
export class EventsModule {}
