import { Socket } from 'socket.io';
import { AuthorizedUser } from 'src/shared/types/auth-user';
import { WorkspaceRole } from 'src/workspaces/constants/workspace-role';
import type { MessageAttachmentType } from '../constants/message-attachment';

export interface AuthenticatedSocket extends Socket {
  user: AuthorizedUser;
}

// Incoming payloads (client → server)
export interface JoinRoomPayload {
  chatKey: string;
}

export interface MessageAttachment {
  url: string;
  publicId: string;
  resourceType: MessageAttachmentType; // image pdf video audio
  name: string;
}

export interface MessageReadBy {
  userId: string;
  readAt: Date;
}

export interface SendMessagePayload {
  clientMsgId: string;
  chatKey: string;
  content: string;
  mentions?: string[];
  attachments?: MessageAttachment[];
}

export interface EditMessagePayload extends SendMessagePayload {
  messageId: string;
}

export interface MessageDeletedPayload {
  messageId: string;
  chatKey: string;
}


export interface TypingUpdatePayload {
  chatKey: string;
  userId: string;
  name: string;
  isTyping: boolean;
}

export interface MessageReadPayload {
  chatKey: string;
  messageId: string;
}

export interface PresencePayload {
  roomKey: string;
  userId: string;
  name: string;
}
export interface InviteAcceptedPayload {
  workspaceId: string;
  roomKey: string;
  userId: string;
  name: string;
  role: WorkspaceRole
}

export interface MemberRemovedPayload {
  workspaceId: string;
  roomKey: string;
  userId: string;
  name: string;
}

export interface ChatParticipantsAddedPayload {
  chatKey: string;
  participantIds: string[];
  notifyUserIds?: string[];
  workspaceId: string;
  roomKey?: string;
  addedBy?: string;
  addedByName?: string;
  chatName?: string;
  isChannel?: boolean;
  systemMessage?: Record<string, unknown>;
}

export interface ChatCreatedPayload {
  workspaceId: string;
  roomKey?: string;
  chatKey: string;
  participantIds: string[];
  notifyUserIds: string[];
  createdBy: string;
  createdByName: string;
  chatName?: string;
  isChannel: boolean;
}

export interface PresenceSnapshotPayload {
  onlineUserIds: string[];
}