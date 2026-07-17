import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InvitesService } from './invites.service';
import { CreateInviteDto } from './dtos/send-invite.dto';
import { User } from 'src/shared/decorators/user.decorator';
import type { AuthorizedUser } from 'src/shared/types/auth-user';
import { AuthGuard } from 'src/shared/guards/auth.guard';
import { AcceptInviteDto } from './dtos/accept-invite.dto';
import { InviteStatus } from './constants/status';
import { PreviewInviteDto } from './dtos/preview-invite.dto';

@Controller('invites')
export class InvitesController {
  constructor(private readonly invitesService: InvitesService) {}

  @Get('preview')
  async previewInvite(@Query() query: PreviewInviteDto) {
    const preview = await this.invitesService.previewInvite(
      query.inviteId,
      query.token,
    );
    return {
      statusCode: HttpStatus.OK,
      message: 'Invite preview fetched successfully',
      data: preview,
    };
  }

  @UseGuards(AuthGuard)
  @Post()
  async createInvite(
    @Body() dto: CreateInviteDto,
    @Query() query: { workspaceId: string },
    @User() user: AuthorizedUser,
  ) {
    await this.invitesService.createInvite(dto, query.workspaceId, user);
    return {
      statusCode: HttpStatus.CREATED,
      message:
        'Invite created successfully. Please check your email for the invite link',
    };
  }

  @UseGuards(AuthGuard)
  @Post(':id/respond')
  async respondToInvite(
    @Body() dto: AcceptInviteDto,
    @Param('id') id: string,
    @User() user: AuthorizedUser,
  ) {
    const { workspaceId } = await this.invitesService.respondToInvite(
      dto,
      id,
      user,
    );
    const message = dto.status === InviteStatus.accepted ? 'Accepted' : 'Declined';
    const successMessage = dto.status === InviteStatus.accepted ? 'You have accepted the invite' : 'You have declined the invite';
    return {
      statusCode: HttpStatus.OK,
      message:
        `Invite ${message} successfully. ${successMessage}`,
      data: { workspaceId },
    };
  }

  @UseGuards(AuthGuard)
  @Get()
  async getAllInvitesForWorkspace(@Query() query: { workspaceId: string }) {
    const { invites, totalCount } =
      await this.invitesService.getAllInvitesForWorkspace(query.workspaceId);
    return {
      statusCode: HttpStatus.OK,
      message: 'Invites fetched successfully',
      data: { invites, totalCount },
    };
  }

  @UseGuards(AuthGuard)
  @Get('/received')
  async getReceivedInvitesForUser(@User() user: AuthorizedUser) {
    const { invites, total } = await this.invitesService.getReceivedInvitesForUser(user.email);
    return {
      statusCode: HttpStatus.OK,
      message: 'Received invites fetched successfully',
      data: { invites, total },
    };
  }
}
