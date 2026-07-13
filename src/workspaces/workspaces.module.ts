import { forwardRef, Module } from '@nestjs/common';
import { WorkspacesService } from './workspaces.service';
import { WorkspacesController } from './workspaces.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { Workspace, WorkspaceSchema } from './schemas/workspace.schema';
import { MailsService } from 'src/mails/mails.service';
import { ChatsModule } from 'src/chats/chats.module';
import { InvitesModule } from 'src/invites/invites.module';
import { InvitesService } from 'src/invites/invites.service';

@Module({
  controllers: [WorkspacesController],
  providers: [WorkspacesService, MailsService],
  imports: [
    MongooseModule.forFeature([
      { name: Workspace.name, schema: WorkspaceSchema },
    ]),
    ChatsModule,
    forwardRef(() => InvitesModule)
  ],
  exports: [WorkspacesService]
})
export class WorkspacesModule {}
