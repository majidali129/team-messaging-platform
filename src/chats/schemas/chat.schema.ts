import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ChatDocument = HydratedDocument<Chat>;

@Schema({ timestamps: true })
export class Chat {
  @Prop({
    unique: true,
    sparse: true,
    trim: true,
    type: String,
  })
  chatKey: string; // 'workspaceId:user1Id:user2Id' for 1:1 conversations AND 'workspaceId:conversationName' for group conversations

  @Prop({
    required: [true, 'Workspace ID is required'],
    type: Types.ObjectId,
  })
  workspaceId: Types.ObjectId;

  // name of the conversation, mainly for group conversations.
  @Prop({
    trim: true,
  })
  name?: string;

  @Prop({
    required: [true, 'Mention if the conversation is a channel or not'],
    default: false,
  })
  isChannel?: boolean;

  // @Prop({
  //   required: [true, 'Mention if the channel is private or not'],
  //   default: false,
  // })
  // isPrivate?: boolean;

  @Prop({
    type: Types.ObjectId,
    ref: 'Message',
  })
  lastMessageId?: Types.ObjectId;

  @Prop({
    type: [{ type: Types.ObjectId, ref: 'User' }],
  })
  participants?: Types.ObjectId[];
}

export const ChatSchema = SchemaFactory.createForClass(Chat);
