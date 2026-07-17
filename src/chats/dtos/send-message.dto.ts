import { IsArray, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { MessageAttachment } from '../types/types';

export class SendMessageDto {
  @IsString({ message: 'Client message ID must be a string' })
  @IsNotEmpty({ message: 'Client message ID is required' })
  clientMsgId: string;

  @IsString({ message: 'Chat key must be a string' })
  @IsNotEmpty({ message: 'Chat Key is required' })
  chatKey: string;

  @IsString({ message: 'Content must be a string' })
  @IsNotEmpty()
  content: string;

  @IsMongoId({ each: true })
  @IsOptional()
  mentions?: string[];

  @IsArray()
  @IsOptional()
  attachments?: MessageAttachment[];
}
