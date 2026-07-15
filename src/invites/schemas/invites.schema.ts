import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { WorkspaceRole } from 'src/workspaces/constants/workspace-role';
import { InviteStatus } from '../constants/status';
import mongooseLeanVirtuals from 'mongoose-lean-virtuals';

export type InviteDocument = HydratedDocument<Invite>;

@Schema({ timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } })
export class Invite {
  @Prop({
    workspaceId: [true, 'Workspace ID is required'],
    type: Types.ObjectId,
    ref: 'Workspace',
  })
  workspaceId: Types.ObjectId;

  @Prop({
    type: String,
    required: [true, 'Room key is required'],
    trim: true,
  })
  roomKey: string;

  @Prop({
    required: [true, 'Email of invited user is required'],
    lowercase: true,
  })
  email: string;

  @Prop({
    required: [true, 'Workspace role for the targer user is required'],
    type: String,
    enum: {
      values: Object.values(WorkspaceRole),
      message: `Workspace role could be either ${Object.values(WorkspaceRole).join(', ')}`,
    },
    default: WorkspaceRole.member,
  })
  role: WorkspaceRole;

  @Prop({
    required: [true, 'Invite token is required'],
    trim: true,
    type: String || undefined,
  })
  token?: string; // Hashed version of the invite token

  @Prop({
    type: String,
    required: [true, 'Status for invite is required'],
    enum: {
      values: Object.values(InviteStatus),
      message: `Invite status could be either ${Object.values(InviteStatus).join(', ')}`,
    },
  })
  status: InviteStatus;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: [true, 'Inviter ID is required'],
  })
  invitedBy: Types.ObjectId;

  @Prop({
    required: [true, 'Expiry for token is required'],
    type: Date,
  })
  expiresAt: Date;

  @Prop({
    type: Date,
    default: null,
  })
  acceptedAt: Date;
}

export const InviteSchema = SchemaFactory.createForClass(Invite).plugin(mongooseLeanVirtuals)
