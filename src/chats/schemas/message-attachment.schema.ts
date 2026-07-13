import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MessageAttachment } from '../constants/message-attachment';

@Schema({ _id: false })
export class Attachment {
  @Prop({ required: true, trim: true })
  url: string;

  @Prop({
    required: true,
    type: String,
    enum: Object.values(MessageAttachment),
  })
  type: 'image' | 'video' | 'audio' | 'document';

  @Prop({ required: true, trim: true })
  name: string;
}

export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
