import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { WorkspaceRole } from 'src/workspaces/constants/workspace-role';

export class CreateInviteDto {
  @IsString()
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsEnum(WorkspaceRole, {
    message: `Workspace status could be either ${Object.values(WorkspaceRole).join(', ')}`,
  })
  role: WorkspaceRole;

  @IsString()
  @IsNotEmpty({ message: 'Room key is required' })
  roomKey: string;

}
