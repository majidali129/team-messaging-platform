import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MessageAttachmentType } from '../constants/message-attachment';

@Schema({ _id: false })
export class Attachment {
  @Prop({ required: true, trim: true })
  url: string;

  @Prop({
    required: true,
    type: String,
    enum: Object.values(MessageAttachmentType),
  })
  type: MessageAttachmentType;

  @Prop({ required: true, trim: true })
  name: string;
}

export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
