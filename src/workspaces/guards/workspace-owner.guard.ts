import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Request } from 'express';
import { Model, Types } from 'mongoose';
import { Workspace } from '../schemas/workspace.schema';

@Injectable()
export class WorkspaceOwnershipGuard implements CanActivate {
  constructor(
    @InjectModel(Workspace.name) private workspaceModel: Model<Workspace>,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req: Request = ctx.switchToHttp().getRequest();
    const user = req.user;
    const workspaceId = req?.params?.id as string;

    if (!workspaceId) return true;
    if (!Types.ObjectId.isValid(workspaceId))
      throw new BadRequestException('Invalid workspace ID');

    const workspace = await this.workspaceModel
      .findById(workspaceId).select('ownerId')
      .lean()
      .exec();
    if (!workspace)
      throw new NotFoundException(
        'Workspace not found OR has already been deleted',
      );

    const isOwner = user.id.toString() === workspace.ownerId.toString();
    if (!isOwner)
      throw new ForbiddenException(
        'You do not have permissions to perform this action',
      );
    return true;
  }
}
