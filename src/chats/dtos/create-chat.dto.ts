import {
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateChatDto {
  @IsMongoId({ each: true })
  @IsOptional()
  participants?: string[]; // only for DM — pass the other user's ID

  @IsBoolean()
  @IsOptional()
  isChannel?: boolean; // true = group channel, false = DM

  @IsString()
  @IsOptional()
  name?: string;

  @IsMongoId()
  @IsNotEmpty()
  workspaceId: string;
}
