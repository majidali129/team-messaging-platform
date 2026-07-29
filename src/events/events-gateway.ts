import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server } from 'socket.io';
import { ChatsService } from 'src/chats/chats.service';
import { Events } from 'src/events/constants/events';
import type {
  AuthenticatedSocket,
  ChatCreatedPayload,
  ChatParticipantsAddedPayload,
  EditMessagePayload,
  InviteAcceptedPayload,
  JoinRoomPayload,
  MemberRemovedPayload,
  MessageDeletedPayload,
  MessageReadPayload,
  PresencePayload,
  SendMessagePayload,
  TypingUpdatePayload,
} from 'src/chats/types/types';
import { Workspace } from 'src/workspaces/schemas/workspace.schema';
import { WorkspacesService } from 'src/workspaces/workspaces.service';

@WebSocketGateway({
  cors: {
    origin: [
      'https://teams-messaging-client.vercel.app',
      'http://localhost:5173',
    ],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'PUT'],
    credentials: true,
  },
  namespace: '/chats',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  private readonly logger = new Logger(ChatGateway.name);
  private presence = new Map<string, Set<string>>();
  private tabVisibility = new Map<string, boolean>();
  private lastKnownOnline = new Map<string, boolean>();

  constructor(
    private readonly chatsService: ChatsService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  private isSocketVisible(socketId: string): boolean {
    return this.tabVisibility.get(socketId) ?? true;
  }

  private isUserOnline(userId: string): boolean {
    const socketIds = this.presence.get(userId);
    if (!socketIds || socketIds.size === 0) return false;
    return Array.from(socketIds).some((id) => this.isSocketVisible(id));
  }

  private getConnectedSocket(socketId: string): AuthenticatedSocket | undefined {
    const sockets = this.server.sockets as unknown as
      | Map<string, AuthenticatedSocket>
      | { sockets: Map<string, AuthenticatedSocket> };

    if (sockets instanceof Map) {
      return sockets.get(socketId);
    }

    return sockets.sockets?.get(socketId);
  }

  private joinUserSocketsToRoom(userId: string, room: string): void {
    const socketIds = this.presence.get(userId);
    if (!socketIds) return;
    socketIds.forEach((socketId) => {
      this.getConnectedSocket(socketId)?.join(room);
    });
  }

  private emitToUser(userId: string, event: string, payload: unknown): void {
    const socketIds = this.presence.get(userId);
    if (!socketIds) return;
    socketIds.forEach((socketId) => {
      this.getConnectedSocket(socketId)?.emit(event, payload);
    });
  }

  private async broadcastPresenceChange(
    userId: string,
    userName: string,
  ): Promise<void> {
    const online = this.isUserOnline(userId);
    const wasOnline = this.lastKnownOnline.get(userId) ?? false;
    if (online === wasOnline) return;
    this.lastKnownOnline.set(userId, online);
    const event = online ? Events.PRESENCE_ONLINE : Events.PRESENCE_OFFLINE;
    const userWorkspaces = await this.workspacesService.findAllByUserId(userId);
    userWorkspaces.forEach((workspace) => {
      this.server.to(workspace.roomKey).emit(event, {
        roomKey: workspace.roomKey,
        userId,
        name: userName,
      });
    });
  }

  afterInit() {
    this.logger.log('ChatGateway initialized');
  }
  async handleConnection(@ConnectedSocket() socket: AuthenticatedSocket) {
    const token = this.extractToken(socket)!;
    try {
      const payload: { sub: string; name: string; email: string } =
        await this.jwtService.verifyAsync(token, {
          secret: this.configService.get<string>('ACCESS_TOKEN_SECRET'),
        });

      socket.user = {
        id: payload.sub,
        name: payload.name,
        email: payload.email,
      };

      const userId = socket.user.id;

      const userWorkspaces= await this.workspacesService.findAllByUserId(userId);
      userWorkspaces.forEach(async (workspace) => {
        await socket.join(workspace.roomKey);
      });

      const chatKeys = await this.chatsService.getUserChatKeys(userId);
      await Promise.all(chatKeys.map((chatKey) => socket.join(chatKey)));

      // track presence
      if (!this.presence.has(userId)) this.presence.set(userId, new Set());
      this.presence.get(userId)!.add(socket.id);
      this.tabVisibility.set(socket.id, true);

      const onlineUserIds = Array.from(this.presence.keys()).filter(id => id !== userId && this.isUserOnline(id))

      socket.emit(Events.PRESENCE_SNAPSHOT, { onlineUserIds });
      await this.broadcastPresenceChange(userId, socket.user.name);

      if (this.presence.get(userId)!.size > 0) {
        const presencePayload = (workspace: Workspace): PresencePayload => ({
          roomKey: workspace.roomKey,
          userId,
          name: socket.user.name,
        })

        userWorkspaces.forEach(workspace => {
          socket.to(workspace.roomKey).emit(Events.PRESENCE_ONLINE, presencePayload(workspace));
        });
      }

      this.logger.log(`Connected: ${userId} (socket: ${socket.id})`);
    } catch {
      socket.emit(Events.ERROR, { message: 'Unauthorized: Invalid token' });
      socket.disconnect();
      return;
    }
  }

  handleDisconnect(@ConnectedSocket() socket: AuthenticatedSocket) {
    if (!socket.user) return;
    const userId = socket.user.id;
    const sockets = this.presence.get(userId);

    this.tabVisibility.delete(socket.id);

    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) this.presence.delete(userId);
    }
    this.broadcastPresenceChange(userId, socket.user.name);

    this.logger.log(`Disconnected: ${userId} (socket: ${socket.id})`);
  }

  @OnEvent(Events.INVITE_ACCEPTED)
  handleInviteAccepted(payload: InviteAcceptedPayload) {
    console.log('event_responded: ', payload);
    this.server.to(payload.roomKey).emit(Events.INVITE_ACCEPTED, payload);
    this.logger.log(`Invite accepted: ${payload.userId} (room: ${payload.roomKey})`);
    return { event: Events.INVITE_ACCEPTED, payload };
  }

  @OnEvent(Events.MEMBER_REMOVED)
  handleMemberRemoved(payload: MemberRemovedPayload){
    this.server.to(payload.roomKey).emit(Events.MEMBER_REMOVED, payload);
    this.logger.log(`Member removed: ${payload.userId} (room: ${payload.roomKey})`);
    return { event: Events.MEMBER_REMOVED, payload };
  }

  @OnEvent(Events.CHAT_CREATED)
  async handleChatCreated(payload: ChatCreatedPayload) {
    const roomKey = await this.workspacesService.getRoomKeyById(payload.workspaceId);
    if (!roomKey) {
      this.logger.warn(`CHAT_CREATED: workspace ${payload.workspaceId} not found`);
      return;
    }

    const eventPayload: ChatCreatedPayload = { ...payload, roomKey };

    this.server.to(roomKey).emit(Events.CHAT_CREATED, eventPayload);

    payload.notifyUserIds.forEach((userId) => {
      this.emitToUser(userId, Events.CHAT_CREATED, eventPayload);
    });

    payload.participantIds.forEach((userId) => {
      this.joinUserSocketsToRoom(userId, payload.chatKey);
    });

    this.logger.log(
      `Chat created: ${payload.chatKey} → notified ${payload.notifyUserIds.length} participant(s)`,
    );
  }

  @OnEvent(Events.CHAT_PARTICIPANTS_ADDED)
  async handleChatParticipantsAdded(payload: ChatParticipantsAddedPayload) {
    const roomKey = await this.workspacesService.getRoomKeyById(payload.workspaceId);
    const eventPayload = roomKey ? { ...payload, roomKey } : payload;
    const notifyUserIds = payload.notifyUserIds ?? payload.participantIds;

    if (roomKey) {
      this.server.to(roomKey).emit(Events.CHAT_PARTICIPANTS_ADDED, eventPayload);
    }

    this.server.to(payload.chatKey).emit(Events.CHAT_PARTICIPANTS_ADDED, eventPayload);

    notifyUserIds.forEach((userId) => {
      this.emitToUser(userId, Events.CHAT_PARTICIPANTS_ADDED, eventPayload);
    });

    notifyUserIds.forEach((userId) => {
      this.joinUserSocketsToRoom(userId, payload.chatKey);
    });

    if (payload.systemMessage) {
      this.server.to(payload.chatKey).emit(
        Events.MESSAGE_RECEIVE,
        payload.systemMessage,
      );
    }

    this.logger.log(
      `Participants added to ${payload.chatKey} → notified ${notifyUserIds.length} user(s)`,
    );
  }

  // ROOMS ===========================
  @SubscribeMessage(Events.ROOM_JOIN)
  async handleRoomJoin(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: JoinRoomPayload,
  ) {
    await socket.join(payload.chatKey);
    this.logger.log(`${socket.user.id} joined the room: ${payload.chatKey}`);
    return { event: Events.ROOM_JOIN, chatKey: payload.chatKey };
  }

  @SubscribeMessage(Events.ROOM_LEAVE)
  async handleRoomLeave(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: JoinRoomPayload,
  ) {
    await socket.leave(payload.chatKey);
    this.logger.log(`${socket.user.id} left the room: ${payload.chatKey}`);
    return { event: Events.ROOM_LEAVE, chatKey: payload.chatKey };
  };

  @SubscribeMessage(Events.MESSAGE_SEND)
  async handleMessageSend(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: SendMessagePayload,
  ) {

    console.log('payload_socket: ', payload)
    const message = await this.chatsService.sendMessage(socket.user, {
      clientMsgId: payload.clientMsgId,
      chatKey: payload.chatKey,
      content: payload.content,
      mentions: payload.mentions,
      attachments: payload.attachments ?? [],
    });
    this.server.to(payload.chatKey).emit(Events.MESSAGE_RECEIVE, message);
  }


  @SubscribeMessage(Events.MESSAGE_EDITED)
  async handleMessageEdit(@ConnectedSocket() socket: AuthenticatedSocket, @MessageBody() payload: EditMessagePayload) {
    const message = await this.chatsService.editMessage(payload.messageId, socket.user.id, {
      clientMsgId: payload.clientMsgId,
      chatKey: payload.chatKey,
      content: payload.content,
      mentions: payload.mentions,
      attachments: payload.attachments ?? [],
    });
    this.server.to(payload.chatKey).emit(Events.MESSAGE_EDITED, message);
    this.logger.log(`Message edited: ${payload.messageId} (chat: ${payload.chatKey})`);
    return { event: Events.MESSAGE_EDITED, payload };
  }

  @SubscribeMessage(Events.MESSAGE_DELETED)
  async handleMessageDelete(@ConnectedSocket() socket: AuthenticatedSocket, @MessageBody() payload: MessageDeletedPayload) {
    const message = await this.chatsService.deleteMessage(payload.messageId, socket.user.id);
    this.server.to(payload.chatKey).emit(Events.MESSAGE_DELETED, message);
    this.logger.log(`Message deleted: ${payload.messageId} (chat: ${payload.chatKey})`);
    return { event: Events.MESSAGE_DELETED, payload };
  }

  @SubscribeMessage(Events.MESSAGE_READ)
  async handleMessageRead(@ConnectedSocket() socket: AuthenticatedSocket, @MessageBody() payload: MessageReadPayload) {
    const message = await this.chatsService.markMessageAsRead(socket.user.id, payload);
    console.log('message_read: ', message);
    this.server.to(payload.chatKey).emit(Events.MESSAGE_READ_RECEIPT, message);
    this.logger.log(`Message read: ${payload.messageId} (chat: ${payload.chatKey})`);
    return { event: Events.MESSAGE_READ_RECEIPT, payload };
  }

  @SubscribeMessage(Events.TYPING_UPDATE)
  async handleTypingUpdate(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: TypingUpdatePayload,
  ) {
    socket.to(payload.chatKey).emit(Events.TYPING_UPDATE, {
      chatKey: payload.chatKey,
      userId: payload.userId,
      name: payload.name,
      isTyping: payload.isTyping,
    });
  }

  
  @SubscribeMessage(Events.PRESENCE_TAB_HIDDEN)
  async handleTabHidden(@ConnectedSocket() socket: AuthenticatedSocket) {
    if (!socket.user) return;
    this.tabVisibility.set(socket.id, false);
    await this.broadcastPresenceChange(socket.user.id, socket.user.name);
  }
  @SubscribeMessage(Events.PRESENCE_TAB_VISIBLE)
  async handleTabVisible(@ConnectedSocket() socket: AuthenticatedSocket) {
    if (!socket.user) return;
    this.tabVisibility.set(socket.id, true);
    await this.broadcastPresenceChange(socket.user.id, socket.user.name);
  }

  private extractToken(socket: AuthenticatedSocket) {
    const token =
      (socket.handshake.auth?.token as string) ||
      (socket.handshake.headers?.authorization?.split(' ')[1] as string) ||
      (socket.handshake.query?.token as string);

    if (!token) {
      socket.emit(Events.ERROR, { message: 'Unauthorized Access' });
      socket.disconnect();
      return;
    }
    return token;
  }
}
