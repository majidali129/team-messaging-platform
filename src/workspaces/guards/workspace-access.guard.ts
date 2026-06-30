import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Model, Types } from 'mongoose';
import { Workspace } from '../schemas/workspace.schema';

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    @InjectModel(Workspace.name) private workspaceModel: Model<Workspace>,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req: Request = ctx.switchToHttp().getRequest();
    const user = req.user;
    const workspaceId = req.params?.id as string;

    if (!workspaceId) return true;
    if (!Types.ObjectId.isValid(workspaceId))
      throw new BadRequestException('Invalid workspace ID');

    const isMember = await this.workspaceModel.exists({
      _id: new Types.ObjectId(workspaceId),
      'members.userId': new Types.ObjectId(user.id),
    });

    if (!isMember)
      throw new ForbiddenException(
        'Access to this workspace is limited to members.',
      );

    return true;
  }
}
