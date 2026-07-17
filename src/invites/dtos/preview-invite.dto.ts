import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';

export class PreviewInviteDto {
  @IsMongoId({ message: 'Invalid invite ID.' })
  @IsNotEmpty({ message: 'Invite ID is required.' })
  inviteId: string;

  @IsString()
  @IsNotEmpty({ message: 'The invite token is required.' })
  token: string;
}
