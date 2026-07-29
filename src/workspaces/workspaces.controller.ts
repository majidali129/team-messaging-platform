import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import { WorkspacesService } from './workspaces.service';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import { AuthGuard } from 'src/shared/guards/auth.guard';
import { User } from 'src/shared/decorators/user.decorator';
import type { AuthorizedUser } from 'src/shared/types/auth-user';
import { WorkspaceOwnershipGuard } from './guards/workspace-owner.guard';
import { WorkspaceAccessGuard } from './guards/workspace-access.guard';

@UseGuards(AuthGuard)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) { }

  @Post()
  async create(
    @Body() createWorkspaceDto: CreateWorkspaceDto,
    @User() user: AuthorizedUser,
  ) {
    const { workspace } = await this.workspacesService.create(
      createWorkspaceDto,
      user,
    );
    return {
      statusCode: HttpStatus.CREATED,
      message: 'Workspace created successfully',
      data: workspace,
    };
  }

  @Get()
  async findAll(@User() user: AuthorizedUser) {
    const { workspaces, totalCount } = await this.workspacesService.findAll(user);
    return {
      statusCode: HttpStatus.OK,
      message: 'Workspaced fetched',
      data: {
        workspaces,
        totalCount,
      },
    };
  }

  @UseGuards(WorkspaceAccessGuard)
  @Get(':id')
  async findOne(@Param('id') id: string, @User() user: AuthorizedUser) {
    const { workspace, chatsCount } = await this.workspacesService.findOne(id, user.id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Workspace fetched',
      data: {
        ...workspace,
        chatsCount,
      },
    };
  }

  @UseGuards(WorkspaceAccessGuard)
  @Get(':id/members')
  async getWorkspaceMembers(@Param('id') id: string) {
    const { members } = await this.workspacesService.getWorkspaceMembers(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Workspace members fetched',
      data: {
        members,
        totalCount: members.length
      },
    };
  }

  @Patch(':id')
  @UseGuards(WorkspaceOwnershipGuard)
  async update(
    @Param('id') id: string,
    @Body() updateWorkspaceDto: UpdateWorkspaceDto,
  ) {
    const { updatedWorkspace } = await this.workspacesService.update(
      id,
      updateWorkspaceDto,
    );

    return {
      statusCode: HttpStatus.OK,
      message: 'Workspace updated',
      data: updatedWorkspace,
    };
  }

  @Delete(':id')
  @UseGuards(WorkspaceOwnershipGuard)
  async remove(@Param('id') id: string) {
    const { success } = await this.workspacesService.remove(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Workspace deleted',
      data: { success },
    };
  }

  @Delete(':id/members/:memberId')
  @UseGuards(WorkspaceOwnershipGuard)
  async removeMemberFromWorkspace(@Param('id') id: string, @Param('memberId') memberId: string, @User() user: AuthorizedUser) {
    const workspace = await this.workspacesService.removeMemberFromWorkspace(id, memberId, user.id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Member removed from workspace successfully',
      data: workspace,
    };
  }
}
