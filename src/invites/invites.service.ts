import {
  HttpException,
  HttpStatus,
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

@Injectable()
export class InvitesService {
  constructor(
    @InjectModel(Invite.name) private inviteModel: Model<Invite>,
    private readonly mailsService: MailsService,
    private readonly workspaceService: WorkspacesService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}
  async createInvite(
    { email, role }: CreateInviteDto,
    workspaceId: string,
    user: AuthorizedUser,
  ) {
    console.log('user', user);
    const inviteToken = await this.generateToken({ email, workspaceId });
    const hashedToken = await bcrypt.hash(inviteToken, 10);
    const invite = {
      workspaceId: new Types.ObjectId(workspaceId),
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
        'birxment',
        inviteToken,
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

  async acceptInvite(
    { token }: AcceptInviteDto,
    workspaceId: string,
    inviteId: string,
    user: AuthorizedUser,
  ) {
    const decoded: { email: string; workspaceId: string } =
      await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('INVITE_SECRET'),
      });
    const invite = await this.inviteModel.findOne({
      _id: new Types.ObjectId(inviteId),
      workspaceId: new Types.ObjectId(workspaceId),
      status: InviteStatus.pending,
      email: decoded.email,
    });

    if (!invite)
      throw new HttpException(
        'Invalid invite or already accepted',
        HttpStatus.BAD_REQUEST,
      );

    const isTokenValid = await bcrypt.compare(token, invite.token || '');
    if (!isTokenValid)
      throw new UnauthorizedException('Unauthorized: Invalid invite token');

    invite.status = InviteStatus.accepted;
    invite.acceptedAt = new Date();
    invite.token = undefined;

    await invite.save({ validateBeforeSave: false });
    await this.workspaceService.addMemberToWorkspace(
      user.id,
      workspaceId,
      invite.role,
    );
  }

  async getAllInvitesForWorkspace(workspaceId: string) {
    return await this.inviteModel.find({
      workspaceId: new Types.ObjectId(workspaceId),
    });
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
