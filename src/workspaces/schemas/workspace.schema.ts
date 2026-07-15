import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { WorkspaceStatus } from '../constants/workspace-status';
import {
  WorkspaceMember,
  WorkspaceMemberSchema,
} from './workspace-member.schema';

export type WorkspaceDocument = HydratedDocument<Workspace>;

@Schema({
  timestamps: true,
})
export class Workspace {
  @Prop({
    required: [true, 'Workspace name is required'],
    minLength: [3, 'Workspace name must be at least 3 characters long'],
    unique: [true, 'Workspace with this name already exists'],
    trim: true,
  })
  name: string;

  @Prop({
    required: [true, 'ID for workspace owner is required'],
    type: Types.ObjectId,
    ref: 'User',
  })
  ownerId: Types.ObjectId;

  @Prop({
    type: [WorkspaceMemberSchema],
  })
  members: WorkspaceMember[];

  @Prop({
    required: [true, 'Task status is required'],
    type: String,
    default: WorkspaceStatus.active,
    enum: {
      values: Object.values(WorkspaceStatus),
      message: `Workspace status could be either ${Object.values(WorkspaceStatus).join(', ')}`,
    },
  })
  status: WorkspaceStatus;

  @Prop({
    required: [true, 'Room key is required'],
    type: String,
    unique: [true, 'Room key must be unique'],
    trim: true,
  })
  roomKey: string;
}

export const WorkspaceSchema = SchemaFactory.createForClass(Workspace);
