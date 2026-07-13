import {
  BadRequestException,
  forwardRef,
  Inject,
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
import { normalizeItem, normalizeList } from 'src/shared/utils/normalize-response';
import { ChatsService } from 'src/chats/chats.service';
import { InvitesService } from 'src/invites/invites.service';

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectModel(Workspace.name) private workspaceModel: Model<Workspace>,
    private readonly mailsService: MailsService,
    private readonly chatService: ChatsService,
    @Inject(forwardRef(() => InvitesService)) private readonly invitesService: InvitesService,
  ) { }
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
    return { workspace: normalizeItem(createdWorkspace) };
  }

  async findAll({ id }: AuthorizedUser) {
    const query = {
      $or: [
        {
          ownerId: new Types.ObjectId(id),
        },
        {
          "members.userId": new Types.ObjectId(id)
        }
      ]
    }
    const [totalCount, aggregatedWorkspaces] = await Promise.all([
      this.workspaceModel.countDocuments(query),
      this.workspaceModel.aggregate([
        {
          $match: query,
        },
        {
          $lookup: {
            from: 'users',
            localField: 'ownerId',
            foreignField: '_id',
            as: 'owner'
          }
        },
        {
          $unwind: '$owner'
        },
        {
          $addFields: {
            membersCount: {
              $cond: {
                if: { $isArray: "$members" },
                then: { $size: "$members" },
                else: 0
              }
            }
          }
        },
        {
          $project: {
            id: '$_id',
            _id: 0,
            name: 1,
            status: 1,
            "owner.id": "$owner._id",
            "owner.name": 1,
            "owner.email": 1,
            membersCount: "$membersCount",
            createdAt: 1,
            updatedAt: 1
          }
        }
      ])
    ])

    return { workspaces: aggregatedWorkspaces, totalCount }
  }

  async findOne(id: string) {
    const aggregatedWorkspace = await this.workspaceModel.aggregate([
      { $match: { _id: new Types.ObjectId(id) } },
      {
        $lookup: {
          from: 'users',
          localField: 'ownerId',
          foreignField: '_id',
          as: 'owner',
        },
      },
      { $unwind: '$owner' },
      {
        $addFields: {
          membersCount: {
            $cond: {
              if: { $isArray: "$members" },
              then: { $size: "$members" },
              else: 0
            }
          }
        }
      },
      {
        $project: {
          id: '$_id',
          _id: 0,
          name: 1,
          status: 1,
          membersCount: 1,
          "owner.id": "$owner._id",
          "owner.name": 1,
          "owner.email": 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]);
    if (!aggregatedWorkspace || aggregatedWorkspace.length === 0)
      throw new NotFoundException(
        'Workspace not found OR has already been deleted',
      );

    const workspace = aggregatedWorkspace[0];

    const chatsCount = await this.chatService.getChatsCount(id);
    return { workspace, chatsCount };
  }

  async getWorkspaceMembers(id: string) {
    const aggregatedMembers = await this.workspaceModel.aggregate([
      {
        $match: {
          _id: new Types.ObjectId(id)
        }
      },
      {
        $unwind: "$members"
      },
      {
        $lookup: {
          from: 'users',
          let: {
            memberId: '$members.userId',
          },
          pipeline: [
            {
              $match: {
                $expr: {$eq: ["$_id", "$$memberId"]}
              }
            },
            {
              $project: {
                id: '$_id',
                _id: 0,
                name: 1,
                email: 1,
              }
            }
          ],
          as: 'members_user'
        }
      },
      {
        $unwind: {
          path: '$members_user',
          preserveNullAndEmptyArrays: true,
        }
      },
      {
        $group: {
          _id: '$_id',
          members: {
            $push: {
              role: '$members.role',
              joinedAt: '$members.joinedAt',
              user: '$members_user',
            }
          }
        }
      },
      {
        $project: {
          id: '$_id',
          _id: 0,
          members: 1
        }
      }
    ])

    return { members: aggregatedMembers[0].members };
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
    ).lean();

    if (!updatedWorkspace)
      throw new InternalServerErrorException(
        'Error while updating the workspace. Please try again later',
      );

    return { updatedWorkspace: normalizeItem(updatedWorkspace) };
  }

  async remove(id: string) {
    const workspace = await this.workspaceModel.findById(id).lean().exec();
    if (!workspace)
      throw new NotFoundException(
        'Workspace not found OR has already been deleted',
      );

    const deletedWorkspace = await this.workspaceModel.findByIdAndDelete(
      new Types.ObjectId(id),
    ).lean();

    if (!deletedWorkspace)
      throw new InternalServerErrorException(
        'Error while deleting workspace. Please try again later',
      );
    return { success: true, workspace: normalizeItem(deletedWorkspace) };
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
    ).lean()

    if (!updatedWorkspace)
      throw new InternalServerErrorException(
        'Error while adding member to workspace. Please try again later',
      );

    return { updatedWorkspace: normalizeItem(updatedWorkspace) };
  }
}
