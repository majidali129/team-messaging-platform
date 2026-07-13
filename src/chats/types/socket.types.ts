import { Socket } from 'socket.io';
import { AuthorizedUser } from 'src/shared/types/auth-user';

export interface AuthenticatedSocket extends Socket {
  user: AuthorizedUser;
}

// Incoming payloads (client → server)
export interface JoinRoomPayload {
  chatKey: string;
}

export interface SendMessagePayload {
  chatKey: string;
  content: string;
  mentions?: string[];
}


export interface TypingUpdatePayload {
  chatKey: string;
  userId: string;
  name: string;
  isTyping: boolean;
}

export interface ReadMessagePayload {
  messageId: string;
}


export interface PresencePayload {
  userId: string;
  name: string;
}
