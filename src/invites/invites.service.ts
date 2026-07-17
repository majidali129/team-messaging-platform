import {
  ForbiddenException,
  forwardRef,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Invite } from './schemas/invites.schema';
import { Model, Types } from 'mongoose';
import { CreateInviteDto } from './dtos/send-invite.dto';
import { MailsService } from 'src/mails/mails.service';
import { AuthorizedUser } from 'src/shared/types/auth-user';
import { InviteStatus } from './constants/status';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcrypt';
import { AcceptInviteDto } from './dtos/accept-invite.dto';
import { WorkspacesService } from 'src/workspaces/workspaces.service';
import { normalizeList } from 'src/shared/utils/normalize-response';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Events } from 'src/events/constants/events';
import { InviteAcceptedPayload } from 'src/chats/types/types';

@Injectable()
export class InvitesService {
  constructor(
    @InjectModel(Invite.name) private inviteModel: Model<Invite>,
    private readonly mailsService: MailsService,
    @Inject(forwardRef(() => WorkspacesService)) private readonly workspaceService: WorkspacesService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2
  ) {}

  async createInvite(
    { email, role, roomKey }: CreateInviteDto,
    workspaceId: string,
    user: AuthorizedUser,
  ) {
    const { workspace } = await this.workspaceService.findOne(workspaceId);
    const inviteToken = await this.generateToken({ email, workspaceId });
    const hashedToken = await bcrypt.hash(inviteToken, 10);
    const invite = {
      workspaceId: new Types.ObjectId(workspaceId),
      roomKey,
      email,
      role,
      token: hashedToken,
      status: InviteStatus.pending,
      invitedBy: new Types.ObjectId(user?.id),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 1d
    };

    const createdInvite = await this.inviteModel.create(invite);
    if (!createdInvite)
      throw new InternalServerErrorException(
        'Error while creating invite. Please try later',
      );

    try {
      await this.mailsService.sendInvitationMail(
        email,
        user.name,
        workspace.name,
        inviteToken,
        createdInvite._id.toString(),
      );
    } catch (error) {
      const errorMsg =
        error instanceof Error
          ? error.message
          : 'An unknown email error occured';

      throw new HttpException(
        `Invitation document created, but email dispatch failed: ${errorMsg}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
    return createdInvite;
  }

  async previewInvite(inviteId: string, token: string) {
    await this.validateInviteToken(inviteId, token);

    const invite = await this.inviteModel
      .findOne({
        _id: new Types.ObjectId(inviteId),
        status: InviteStatus.pending,
        expiresAt: { $gt: new Date() },
      })
      .populate('workspaceId', 'name _id')
      .populate('invitedBy', 'name _id')
      .lean()
      .exec();

    if (!invite) {
      throw new HttpException(
        'Invalid invite or expired',
        HttpStatus.BAD_REQUEST,
      );
    }

    const workspace = invite.workspaceId as unknown as {
      _id: Types.ObjectId;
      name: string;
    };
    const invitedBy = invite.invitedBy as unknown as {
      _id: Types.ObjectId;
      name: string;
    };

    return {
      inviteId: invite._id.toString(),
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      workspace: {
        id: workspace._id.toString(),
        name: workspace.name,
      },
      invitedBy: {
        name: invitedBy.name,
      },
    };
  }

  async respondToInvite(
    { workspaceId, token, status }: AcceptInviteDto,
    inviteId: string,
    user: AuthorizedUser,
  ) {
    const invite = await this.inviteModel.findOne({
      _id: new Types.ObjectId(inviteId),
      status: InviteStatus.pending,
      expiresAt: { $gt: new Date() },
    });

    if (!invite)
      throw new HttpException(
        'Invalid invite or expired',
        HttpStatus.BAD_REQUEST,
      );

    if (invite.email !== user.email) {
      throw new ForbiddenException(
        'Forbidden: You are not the invitee',
      );
    }

    if (token) {
      await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('INVITE_SECRET'),
      });

      const isTokenValid = await bcrypt.compare(token, invite.token || '');
      if (!isTokenValid)
        throw new UnauthorizedException('Unauthorized: Invalid invite token');
    }

    invite.status = status === 'accepted' ? InviteStatus.accepted : InviteStatus.declined;
    if (status === 'accepted') {
      invite.acceptedAt = new Date();
    }
    invite.token = undefined;

    await invite.save({ validateBeforeSave: false });

    const resolvedWorkspaceId =
      workspaceId || invite.workspaceId.toString();

    const payload: InviteAcceptedPayload = {
      workspaceId: resolvedWorkspaceId,
      roomKey: invite.roomKey,
      userId: user.id,
      name: user.name,
      role: invite.role,
    };

    if (status === 'accepted') {
      await this.workspaceService.addMemberToWorkspace(
        user.id,
        resolvedWorkspaceId,
        invite.role,
      );
      this.eventEmitter.emit(Events.INVITE_ACCEPTED, payload);
    }

    return { workspaceId: resolvedWorkspaceId };
  }

  async getAllInvitesForWorkspace(workspaceId: string) {
    const [aggregatedInvites, totalCount] = await Promise.all([this.inviteModel.aggregate([
      {
        $match: {
          workspaceId: new Types.ObjectId(workspaceId),
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'invitedBy',
          foreignField: '_id',
          as: 'invitedBy',
        }
      },
      {
        $unwind: '$invitedBy',
      },
      {
        $project: {
          id: '$_id',
          _id: 0,
          email: 1,
          role: 1,
          status: 1,
          "invitedBy.id": "$invitedBy._id",
          "invitedBy.name": "$invitedBy.name",
          "invitedBy.email": "$invitedBy.email",
          acceptedAt: 1,
          expiresAt: 1,
          createdAt: 1,
          updatedAt: 1,
        }
      },
    ]), 
  this.inviteModel.countDocuments({
      workspaceId: new Types.ObjectId(workspaceId),
    }).lean().exec(),
  ]);
  return { invites: aggregatedInvites, totalCount };
  }

  async getReceivedInvitesForUser(email: string) {
    const [invites, total] = await Promise.all([
      this.inviteModel.find({
        email: email,
        status: InviteStatus.pending,
        expiresAt: { $gt: new Date() },
      }).populate('workspaceId', 'name _id').populate('invitedBy', 'name email _id').select('_id workspaceId email role status invitedBy expiresAt acceptedAt createdAt updatedAt updatedAt')
      .lean().exec(),
      this.inviteModel.countDocuments({
        email: email,
        status: InviteStatus.pending,
        expiresAt: { $gt: new Date() },
      }).lean().exec()
    ]);
    return { invites: normalizeList(invites), total };
  }

  private async validateInviteToken(inviteId: string, token: string) {
    const invite = await this.inviteModel.findOne({
      _id: new Types.ObjectId(inviteId),
      status: InviteStatus.pending,
      expiresAt: { $gt: new Date() },
    });

    if (!invite) {
      throw new HttpException(
        'Invalid invite or expired',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.jwtService.verifyAsync(token, {
      secret: this.configService.get<string>('INVITE_SECRET'),
    });

    const isTokenValid = await bcrypt.compare(token, invite.token || '');
    if (!isTokenValid) {
      throw new UnauthorizedException('Unauthorized: Invalid invite token');
    }
  }

  private async generateToken(payload: {
    email: string;
    workspaceId: string;
  }): Promise<string> {
    return await this.jwtService.signAsync(payload, {
      secret: this.configService.get<string>('INVITE_SECRET'),
      expiresIn: this.configService.get<string>('INVITE_EXPIRY') as '1d',
    });
  }
}
