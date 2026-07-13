import { IsMongoId } from 'class-validator';

export class AddParticipantsDto {
  @IsMongoId({ each: true })
  participants: string[];
}
