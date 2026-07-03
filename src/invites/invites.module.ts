import { Module } from '@nestjs/common';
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

@Module({
  controllers: [InvitesController],
  imports: [
    MongooseModule.forFeature([
      { name: Invite.name, schema: InviteSchema },
      { name: Workspace.name, schema: WorkspaceSchema },
    ]),
  ],
  providers: [InvitesService, MailsService, WorkspacesService],
})
export class InvitesModule {}
