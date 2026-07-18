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

  constructor(
    private readonly chatsService: ChatsService,
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    private readonly workspacesService: WorkspacesService,
  ) {}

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

      // join workspaces rooms
      const userWorkspaces= await this.workspacesService.findAllByUserId(userId);
      userWorkspaces.forEach(async (workspace) => {
        await socket.join(workspace.roomKey);
      });

      // Join every chat room the user participates in (not just the one
      // currently open) so their socket keeps receiving message events for
      // chat-list previews, unread counts, etc. even when that chat isn't
      // open on screen.
      const chatKeys = await this.chatsService.getUserChatKeys(userId);
      await Promise.all(chatKeys.map((chatKey) => socket.join(chatKey)));

      // track presence
      if (!this.presence.has(userId)) {
        this.presence.set(userId, new Set());
      }
      this.presence.get(userId)!.add(socket.id);

      console.log(this.presence)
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

    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        this.presence.delete(userId);
      }
    }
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

  // Newly added chat participants haven't joined the chatKey room yet (that
  // only happens at socket connect time), so without this they'd miss live
  // message events for the chat until they reconnect.
  @OnEvent(Events.CHAT_PARTICIPANTS_ADDED)
  handleChatParticipantsAdded(payload: ChatParticipantsAddedPayload) {
    payload.participantIds.forEach((userId) => {
      const socketIds = this.presence.get(userId);
      if (!socketIds) return;
      socketIds.forEach((socketId) => {
        this.server.sockets.sockets.get(socketId)?.join(payload.chatKey);
      });
    });
    this.logger.log(
      `Joined ${payload.participantIds.length} participant(s) to chat room: ${payload.chatKey}`,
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
  }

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
