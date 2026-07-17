import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MessageAttachmentType } from '../constants/message-attachment';

@Schema({ _id: false })
export class Attachment {
  @Prop({ required: true, trim: true })
  url: string;

  @Prop({
    required: true, trim: true
  })
  publicId: string

  @Prop({
    required: true,
    type: String,
    enum: Object.values(MessageAttachmentType),
  })
  resourceType: MessageAttachmentType;

  @Prop({ required: true, trim: true })
  name: string;
}

export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
