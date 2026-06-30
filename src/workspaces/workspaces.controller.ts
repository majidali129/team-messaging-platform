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
  constructor(private readonly workspacesService: WorkspacesService) {}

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
  async findAll() {
    const { workspaces } = await this.workspacesService.findAll();
    return {
      statusCode: HttpStatus.OK,
      message: 'Workspaced fetched',
      data: workspaces,
    };
  }

  @UseGuards(WorkspaceAccessGuard)
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const { workspace } = await this.workspacesService.findOne(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Workspace fetched',
      data: workspace,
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
}
