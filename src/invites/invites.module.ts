import { forwardRef, Module } from '@nestjs/common';
import { InvitesController } from './invites.controller';
import { InvitesService } from './invites.service';
import { MongooseModule } from '@nestjs/mongoose';
import { Invite, InviteSchema } from './schemas/invites.schema';
import { MailsService } from 'src/mails/mails.service';
import { WorkspacesService } from 'src/workspaces/workspaces.service';
import {
  Workspace,
  WorkspaceSchema,
} from 'src/workspaces/schemas/workspace.schema';
import { ChatsModule } from 'src/chats/chats.module';
import { WorkspacesModule } from 'src/workspaces/workspaces.module';

@Module({
  controllers: [InvitesController],
  imports: [
    MongooseModule.forFeature([
      { name: Invite.name, schema: InviteSchema },
      { name: Workspace.name, schema: WorkspaceSchema },
    ]),
    ChatsModule,
    forwardRef(() => WorkspacesModule)
  ],
  providers: [InvitesService, MailsService],
  exports: [InvitesService]
})
export class InvitesModule {}
