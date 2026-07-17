import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ChatsService } from './chats.service';
import { CreateChatDto } from './dtos/create-chat.dto';
import { User } from 'src/shared/decorators/user.decorator';
import type { AuthorizedUser } from 'src/shared/types/auth-user';
import { SendMessageDto } from './dtos/send-message.dto';
import { AuthGuard } from 'src/shared/guards/auth.guard';
import { AddParticipantsDto } from './dtos/add-participants.dto';
import { MessageReadDto } from './dtos/message-read.dto';

@UseGuards(AuthGuard)
@Controller()
export class ChatsController {
  constructor(private readonly chatService: ChatsService) {}

  @Post('chats')
  async createChat(@Body() dto: CreateChatDto, @User() user: AuthorizedUser) {
    const chat = await this.chatService.createChat(dto, user);
    return {
      statusCode: HttpStatus.CREATED,
      message: 'Chat created',
      data: chat,
    };
  }

  @Patch('chats/:id')
  async addParticipantsToChat(
    @Param('id') id: string,
    @Body() dto: AddParticipantsDto,
    @User() user: AuthorizedUser,
  ) {
    const updatedChat = await this.chatService.addParticipantsToChat(
      dto,
      user,
      id,
    );

    return {
      statusCode: HttpStatus.OK,
      message: `Participants added to chat`,
      data: updatedChat,
    };
  }

  @Get('chats')
  async getAllChats(@Query('workspaceId') workspaceId: string, @User() user: AuthorizedUser) {
    const { chats, total } = await this.chatService.getAllChats(workspaceId, user.id);
    return {
      statusCode: HttpStatus.OK,
      message: 'All chats fetched successfully',
      data: {
        chats,
        total,
      },
    };
  }

  @Get('chats/:chatKey')
  async getSingleChat(@Param('chatKey') chatKey: string, @User() user: AuthorizedUser) {
    const chat = await this.chatService.getSingleChat(chatKey, user.id);
    return {
      statusCode: HttpStatus.OK,
      message: 'chat fetched successfully',
      data: chat,
    };
  }

  // ============= Messages ===============
  @Post('messages')
  async sendMessage(@User() user: AuthorizedUser, @Body() dto: SendMessageDto) {
    const message = await this.chatService.sendMessage(user, dto);
    return {
      statusCode: HttpStatus.CREATED,
      message: 'Message sent',
      data: message,
    };
  }

  @Get('chats/:chatKey/messages')
  async getChatMessages(@Param('chatKey') chatKey: string) {
    const { messages, total } = await this.chatService.getChatMessages(chatKey);
    return {
      statusCode: HttpStatus.OK,
      message: 'All chat messags fetched',
      data: {
        messages,
        total,
      },
    };
  }

  @Post('messages/:messageId/read')
  async markMessageAsRead(
    @User() user: AuthorizedUser,
    @Body() dto: MessageReadDto,
  ) {
    await this.chatService.markMessageAsRead(user.id, dto);
    return {
      statusCode: HttpStatus.OK,
      message: 'Message marked as read',
    };
  }

  // Mark all messages in a chat as read
  @Post('chats/:chatId/read')
  async markAllAsRead(
    @User() user: AuthorizedUser,
    @Param('chatId') chatId: string,
  ) {
    const msgs = await this.chatService.markAllMessagesAsRead(chatId, user.id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Messages marked as read',
      data: msgs,
    };
  }

  @Delete('messages/:id')
  async deleteMessage(@User() user: AuthorizedUser, @Param('id') messageId: string) {
    const deletedMessage = await this.chatService.deleteMessage(messageId, user.id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Message deleted',
      data: deletedMessage,
    };
  }

  @Patch('messages/:id')
  async editMessage(@User() user: AuthorizedUser, @Param('id') messageId: string, @Body() dto: SendMessageDto) {
    const editedMessage = await this.chatService.editMessage(messageId, user.id, dto);
    return {
      statusCode: HttpStatus.OK,
      message: 'Message edited',
      data: editedMessage,
    };
  }

  @Get('messages/:id')
  async getMessageById(@Param('id') messageId: string) {
    const message = await this.chatService.getMessageById(messageId);
    return {
      statusCode: HttpStatus.OK,
      message: 'Message fetched',
      data: message,
    };
  }
}
