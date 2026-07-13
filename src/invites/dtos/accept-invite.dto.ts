import { IsEnum, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class AcceptInviteDto {
  @IsMongoId({ message: 'Invalid workspace ID.' })
  @IsNotEmpty({ message: 'Workspace IDis required.' })
  @IsOptional()
  workspaceId?: string;

  @IsString()
  @IsNotEmpty({ message: 'The invite token is required.' })
  @IsOptional()
  token?: string;

  @IsEnum(['accepted', 'declined'], {message: 'Status must be one of: accepted, declined'})
  @IsNotEmpty({ message: 'The invite status is required.' })
  status: 'accepted' | 'declined';
}
