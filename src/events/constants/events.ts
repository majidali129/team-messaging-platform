export const Events = {
  INVITE_ACCEPTED: 'invite:accepted',
  INVITE_DECLINED: 'invite:declined',
  MEMBER_REMOVED: 'member:removed',
  CHAT_PARTICIPANTS_ADDED: 'chat:participants:added',
  CHAT_CREATED: 'chat:created',
  // Client → Server
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  MESSAGE_SEND: 'message:send',
  MESSAGE_READ: 'message:read',
  TYPING_START: 'typing:start',
  TYPING_STOP: 'typing:stop',
  PRESENCE_TAB_HIDDEN: 'presence:tab:hidden',
  PRESENCE_TAB_VISIBLE: 'presence:tab:visible',

  // Server → Client
  MESSAGE_RECEIVE: 'message:receive',
  MESSAGE_DELETED: 'message:deleted',
  MESSAGE_READ_RECEIPT: 'message:read:receipt',
  MESSAGE_EDITED: 'message:edited',
  TYPING_UPDATE: 'typing:update',
  PRESENCE_ONLINE: 'presence:online',
  PRESENCE_OFFLINE: 'presence:offline',
  PRESENCE_SNAPSHOT: 'presence:snapshot',
  ERROR: 'error',
} as const;
