import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InvitesService } from './invites.service';
import { CreateInviteDto } from './dtos/send-invite.dto';
import { User } from 'src/shared/decorators/user.decorator';
import type { AuthorizedUser } from 'src/shared/types/auth-user';
import { AuthGuard } from 'src/shared/guards/auth.guard';
import { AcceptInviteDto } from './dtos/accept-invite.dto';

@UseGuards(AuthGuard)
@Controller('/workspaces/:workspaceId/invites')
export class InvitesController {
  constructor(private readonly invitesService: InvitesService) {}

  @Post()
  async createInvite(
    @Body() dto: CreateInviteDto,
    @Param('workspaceId') workspaceId: string,
    @User() user: AuthorizedUser,
  ) {
    await this.invitesService.createInvite(dto, workspaceId, user);
    return {
      statusCode: HttpStatus.CREATED,
      message:
        'Invite created successfully. Please check your email for the invite link',
    };
  }

  @Post(':id/accept')
  async acceptInvite(
    @Body() dto: AcceptInviteDto,
    @Param() params: { workspaceId: string; id: string },
    @User() user: AuthorizedUser,
  ) {
    await this.invitesService.acceptInvite(
      dto,
      params.workspaceId,
      params.id,
      user,
    );
    return {
      statusCode: HttpStatus.OK,
      message:
        'Invite accepted successfully. You are now a member of the workspace',
    };
  }

  @Get()
  async getAllInvitesForWorkspace(@Param('workspaceId') workspaceId: string) {
    const invites =
      await this.invitesService.getAllInvitesForWorkspace(workspaceId);
    return {
      statusCode: HttpStatus.OK,
      message: 'Invites fetched successfully',
      data: invites,
    };
  }
}
