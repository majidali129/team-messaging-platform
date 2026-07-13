import { IsArray, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { MessageAttachment } from '../constants/message-attachment';

export class SendMessageDto {
  @IsString({ message: 'Chat key must be a string' })
  @IsNotEmpty({ message: 'Chat Key is required' })
  chatKey: string;

  @IsString()
  @IsNotEmpty({ message: 'Content for message is required' })
  content: string;

  @IsMongoId({ each: true })
  @IsOptional()
  mentions?: string[];

  @IsArray()
  @IsOptional()
  attachments?: {url: string; type: MessageAttachment; name: string}[];
}
