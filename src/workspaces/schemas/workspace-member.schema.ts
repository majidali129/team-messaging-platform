import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { WorkspaceRole } from '../constants/workspace-role';

@Schema({ _id: false })
export class WorkspaceMember {
  @Prop({
    required: [true, 'User ID is required for members'],
    type: Types.ObjectId,
    ref: 'User',
  })
  userId: Types.ObjectId;

  @Prop({
    required: [true, 'Member role is required'],
    type: String,
    enum: {
      values: Object.values(WorkspaceRole),
      message: `Role must be either ${Object.values(WorkspaceRole).join(', ')}`,
    },
    default: WorkspaceRole.member,
  })
  role: WorkspaceRole;

  @Prop({
    type: Date,
    default: Date.now,
  })
  joinedAt: Date;
}

export const WorkspaceMemberSchema =
  SchemaFactory.createForClass(WorkspaceMember);
