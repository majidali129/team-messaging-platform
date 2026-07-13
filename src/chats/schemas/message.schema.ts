import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { MessageStatus } from '../constants/message-status';
import { Attachment, AttachmentSchema } from './message-attachment.schema';
import { MessageAttachment } from '../constants/message-attachment';

export type MessageDocument = HydratedDocument<Message>;

@Schema({ timestamps: true })
export class Message {
  @Prop({
    required: [true, 'Message content is required'],
    trim: true,
  })
  content: string;

  @Prop({
    required: [true, 'Message status is required'],
    type: String,
    enum: {
      values: Object.values(MessageStatus),
      message: `Status must be one of the following: ${Object.values(MessageStatus).join(', ')}`,
    },
    default: MessageStatus.pending,
  })
  status: MessageStatus;

  @Prop({
    required: [true, 'Sender ID is required'],
    type: Types.ObjectId,
    ref: 'User',
  })
  senderId: Types.ObjectId;

  @Prop({
    required: [true, 'Chat key is required'],
    type: String,
  })
  chatKey: string;

  @Prop({
    type: [{ type: Types.ObjectId, ref: 'User' }],
    default: [],
  })
  readBy?: Types.ObjectId[]; // Array of user IDs who have read the message in group conversations

  @Prop({
    type: Date,
    default: null,
  })
  readAt: Date; // exact timestamp when the message was read by the user in 1:1 or group conversations

  @Prop({
    type: [AttachmentSchema],
    default: [],
  })
  attachments?: {url: string; type: MessageAttachment; name: string}[];

  @Prop({
    type: Types.ObjectId,
    ref: 'Message',
  })
  prevMessageId?: Types.ObjectId;

  @Prop({
    type: Boolean,
    default: false,
  })
  isDeleted?: boolean;

  @Prop({
    type: Boolean,
    default: false,
  })
  isEdited?: boolean;

  @Prop({
    type: [String],
    default: [],
  })
  reactions?: string[];

  @Prop({
    type: [{ type: Types.ObjectId, ref: 'User' }],
    default: [],
  })
  mentions?: Types.ObjectId[];
}

export const MessageSchema = SchemaFactory.createForClass(Message);
