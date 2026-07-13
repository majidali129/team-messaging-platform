import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import { ChatEvents } from 'src/chats/constants/chat-events';
import type {
  AuthenticatedSocket,
  JoinRoomPayload,
  PresencePayload,
  SendMessagePayload,
  TypingUpdatePayload,
} from 'src/chats/types/socket.types';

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
      // track presence
      if (!this.presence.has(userId)) {
        this.presence.set(userId, new Set());
      }
      this.presence.get(userId)!.add(socket.id);

      if (this.presence.get(userId)!.size === 1) {
        const presencePayload: PresencePayload = {
          userId,
          name: socket.user.name,
        };

        socket.broadcast.emit(ChatEvents.PRESENCE_ONLINE, presencePayload);
      }

      this.logger.log(`Connected: ${userId} (socket: ${socket.id})`);
    } catch {
      socket.emit(ChatEvents.ERROR, { message: 'Unauthorized: Invalid token' });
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
        const presencePayload: PresencePayload = {
          userId,
          name: socket.user.name,
        };

        socket.broadcast.emit(ChatEvents.PRESENCE_OFFLINE, presencePayload);
      }
    }
    this.logger.log(`Disconnected: ${userId} (socket: ${socket.id})`);
  }

  // ROOMS ===========================
  @SubscribeMessage(ChatEvents.ROOM_JOIN)
  async handleRoomJoin(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: JoinRoomPayload,
  ) {
    await socket.join(payload.chatKey);
    this.logger.log(`${socket.user.id} joined the room: ${payload.chatKey}`);
    return { event: ChatEvents.ROOM_JOIN, chatKey: payload.chatKey };
  }

  @SubscribeMessage(ChatEvents.ROOM_LEAVE)
  async handleRoomLeave(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: JoinRoomPayload,
  ) {
    await socket.leave(payload.chatKey);
    this.logger.log(`${socket.user.id} left the room: ${payload.chatKey}`);
    return { event: ChatEvents.ROOM_LEAVE, chatKey: payload.chatKey };
  }

  @SubscribeMessage(ChatEvents.MESSAGE_SEND)
  async handleMessageSend(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: SendMessagePayload,
  ) {
    const message = await this.chatsService.sendMessage(socket.user, {
      chatKey: payload.chatKey,
      content: payload.content,
      mentions: payload.mentions,
    });
    // socket.to(payload.chatKey).emit(ChatEvents.MESSAGE_RECEIVE, message);
    this.server.to(payload.chatKey).emit(ChatEvents.MESSAGE_RECEIVE, message);
  }

  @SubscribeMessage(ChatEvents.TYPING_UPDATE)
  async handleTypingUpdate(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: TypingUpdatePayload,
  ) {
    socket.to(payload.chatKey).emit(ChatEvents.TYPING_UPDATE, {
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
      socket.emit(ChatEvents.ERROR, { message: 'Unauthorized Access' });
      socket.disconnect();
      return;
    }
    return token;
  }
}
