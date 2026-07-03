import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Workspace } from './schemas/workspace.schema';
import { Model, Types } from 'mongoose';
import { AuthorizedUser } from 'src/shared/types/auth-user';
import { WorkspaceRole } from './constants/workspace-role';
import { MailsService } from 'src/mails/mails.service';

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectModel(Workspace.name) private workspaceModel: Model<Workspace>,
    private readonly mailsService: MailsService,
  ) {}
  async create({ name }: CreateWorkspaceDto, user: AuthorizedUser) {
    const isAlreadyExists = await this.workspaceModel
      .findOne({
        name,
      })
      .lean()
      .exec();

    if (isAlreadyExists)
      throw new BadRequestException(
        'Workspace with similar name already exists',
      );

    const createdWorkspace = await this.workspaceModel.create({
      name,
      ownerId: new Types.ObjectId(user.id),
      members: [
        {
          userId: new Types.ObjectId(user.id),
          role: WorkspaceRole.owner,
          joinedAt: new Date(),
        },
      ],
    });
    if (!createdWorkspace)
      throw new InternalServerErrorException(
        'Error while creating workspace. Please try again later',
      );

    //TODO: Implement default public channel creation once workspace created
    return { workspace: createdWorkspace };
  }

  async findAll() {
    const workspaces = await this.workspaceModel.find().exec();
    return { workspaces };
  }

  async findOne(id: string) {
    const workspace = await this.workspaceModel.findById(id).lean().exec();
    if (!workspace)
      throw new NotFoundException(
        'Workspace not found OR has already been deleted',
      );

    return { workspace };
  }

  async update(id: string, updateWorkspaceDto: UpdateWorkspaceDto) {
    const workspace = await this.workspaceModel.findById(id).lean().exec();
    if (!workspace)
      throw new NotFoundException(
        'Workspace not found OR has already been deleted',
      );

    const updatedWorkspace = await this.workspaceModel.findByIdAndUpdate(
      new Types.ObjectId(id),
      updateWorkspaceDto,
      {
        returnDocument: 'after',
      },
    );

    if (!updatedWorkspace)
      throw new InternalServerErrorException(
        'Error while updating the workspace. Please try again later',
      );

    return { updatedWorkspace };
  }

  async remove(id: string) {
    const workspace = await this.workspaceModel.findById(id).lean().exec();
    if (!workspace)
      throw new NotFoundException(
        'Workspace not found OR has already been deleted',
      );

    const deletedWorkspace = await this.workspaceModel.findByIdAndDelete(
      new Types.ObjectId(id),
    );

    if (!deletedWorkspace)
      throw new InternalServerErrorException(
        'Error while deleting workspace. Please try again later',
      );
    return { success: true };
  }

  async addMemberToWorkspace(
    userId: string,
    workspaceId: string,
    role: WorkspaceRole,
  ) {
    const updatedWorkspace = await this.workspaceModel.findByIdAndUpdate(
      workspaceId,
      {
        $addToSet: {
          members: {
            userId: new Types.ObjectId(userId),
            role,
            joinedAt: new Date(),
          },
        },
      },
    );

    if (!updatedWorkspace)
      throw new InternalServerErrorException(
        'Error while adding member to workspace. Please try again later',
      );

    return updatedWorkspace;
  }
}
