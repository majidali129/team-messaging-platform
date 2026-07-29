import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Message } from './schemas/message.schema';
import { Model, PipelineStage, Types } from 'mongoose';
import { CreateChatDto } from './dtos/create-chat.dto';
import { AuthorizedUser } from 'src/shared/types/auth-user';
import { Chat } from './schemas/chat.schema';
import { SendMessageDto } from './dtos/send-message.dto';
import { MessageStatus } from './constants/message-status';
import { AddParticipantsDto } from './dtos/add-participants.dto';
import { MessageType } from './constants/message-type';
import { MessageReadPayload } from './types/types';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Events } from 'src/events/constants/events';

@Injectable()
export class ChatsService {
  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Chat.name) private readonly chatModel: Model<Chat>,
    private readonly eventEmitter: EventEmitter2,
  ) { }

  async createChat(dto: CreateChatDto, user: AuthorizedUser) {
    const isChannel = dto.isChannel ?? false;

    if (isChannel) {
      if (!dto.name) throw new BadRequestException('Chat name is requred');

      const chatKey = `${dto.workspaceId}:${dto.name.toLowerCase().replace(/ /g, '-')}`;
      const existingChat = await this.chatModel.exists({ chatKey });
      if (existingChat)
        throw new BadRequestException(
          'A channel with this name already exists in the workspace.',
        );

      const participants = dto.participants
        ? [user.id, ...dto.participants]
        : [user.id];

      const createdChat = await this.chatModel.create({
        chatKey: chatKey,
        workspaceId: new Types.ObjectId(dto.workspaceId),
        name: dto.name,
        isChannel,
        participants: participants.map((p) => new Types.ObjectId(p)),
      });

      const systemMessage = await this.messageModel.create({
        type: MessageType.system,
        senderId: new Types.ObjectId(user.id),
        chatKey: chatKey,
        content: `Welcome to the channel ${dto.name}`,
        metadata: {
          addeddUsers: dto.participants?.length ? dto.participants.map(p => new Types.ObjectId(p)) : [],
        },
      });

      if (dto.participants?.length) {
        this.eventEmitter.emit(Events.CHAT_PARTICIPANTS_ADDED, {
          chatKey,
          participantIds: dto.participants,
          workspaceId: dto.workspaceId,
        });
      }

      await this.updateLastMessage(chatKey, systemMessage._id);
      const chat = await this.getSingleChat(createdChat.chatKey, user.id);

      this.eventEmitter.emit(Events.CHAT_CREATED, {
        workspaceId: dto.workspaceId,
        chatKey,
        participantIds: participants,
        notifyUserIds: dto.participants ?? [],
        createdBy: user.id,
        createdByName: user.name,
        chatName: dto.name,
        isChannel: true,
      });

      return chat;
    } else {
      if (!dto.participants || dto.participants.length !== 1) {
        throw new BadRequestException(
          'A 1:1 chat must have exactly one participant (the other user).',
        );
      }

      const ids = [user.id, dto.participants[0]]
        .map((id) => id.toString())
        .sort();

      const chatKey = `${dto.workspaceId}:${ids[0]}:${ids[1]}`;
      const existingChat = await this.chatModel
        .findOne({ chatKey })
        .select('chatKey')
        .lean();
      if (existingChat)
        return this.getSingleChat(existingChat.chatKey, user.id);

      await this.chatModel.create({
        chatKey: chatKey,
        workspaceId: new Types.ObjectId(dto.workspaceId),
        isChannel,
        participants: ids.map((id) => new Types.ObjectId(id)),
      });

      const systemMessage = await this.messageModel.create({
        type: MessageType.system,
        senderId: new Types.ObjectId(user.id),
        chatKey: chatKey,
        content: `${user.name} initiated a 1:1 chat with you`,
      });

      this.eventEmitter.emit(Events.CHAT_PARTICIPANTS_ADDED, {
        chatKey,
        participantIds: [dto.participants[0]],
        workspaceId: dto.workspaceId,
      });

      await this.updateLastMessage(chatKey, systemMessage._id);
      const chat = await this.getSingleChat(chatKey, user.id);

      this.eventEmitter.emit(Events.CHAT_CREATED, {
        workspaceId: dto.workspaceId,
        chatKey,
        participantIds: ids,
        notifyUserIds: [dto.participants[0]],
        createdBy: user.id,
        createdByName: user.name,
        isChannel: false,
      });

      return chat;
    }
  }

  async addParticipantsToChat(
    dto: AddParticipantsDto,
    user: AuthorizedUser,
    chatId: string,
  ) {
    const updatedChat = await this.chatModel.findByIdAndUpdate(
      { _id: new Types.ObjectId(chatId) },
      {
        $addToSet: {
          participants: { $each: dto.participants },
        },
      },
      { returnDocument: 'after' },
    );

    if (!updatedChat)
      throw new NotFoundException('Chat not found OR has already been deleted');

    const systemMessage = await this.messageModel.create({
      type: MessageType.system,
      senderId: new Types.ObjectId(user.id),
      chatKey: updatedChat.chatKey,
      content: `${user.name} added ${dto.participants.map(p => `${p}`).join(', ')} to the chat`,
      metadata: {
        addeddUsers: dto.participants.map(p => new Types.ObjectId(p)),
      },
    });

    await this.updateLastMessage(updatedChat.chatKey, systemMessage._id);
    const formattedMessage = await this.getMessageById(systemMessage._id.toString());

    this.eventEmitter.emit(Events.CHAT_PARTICIPANTS_ADDED, {
      chatKey: updatedChat.chatKey,
      participantIds: dto.participants.map(String),
      notifyUserIds: dto.participants.map(String),
      workspaceId: updatedChat.workspaceId.toString(),
      addedBy: user.id,
      addedByName: user.name,
      chatName: updatedChat.name,
      isChannel: updatedChat.isChannel,
      systemMessage: formattedMessage,
    });

    return this.getSingleChat(updatedChat.chatKey, user.id);
  }
  async getUserChatKeys(userId: string): Promise<string[]> {
    const chats = await this.chatModel
      .find({ participants: new Types.ObjectId(userId) })
      .select('chatKey')
      .lean();
    return chats.map((chat) => chat.chatKey);
  }

  async getAllChats(workspaceId: string, userId: string) {
    const [chats, total] = await Promise.all([
      this.chatModel.aggregate([
        {
          $match: {
            workspaceId: new Types.ObjectId(workspaceId),
            participants: { $in: [new Types.ObjectId(userId)] },
          },
        },
        {
          $sort: {
            updatedAt: -1,
            _id: -1,
          },
        },
        {
          $lookup: {
            from: 'users',
            let: {
              participantIds: '$participants',
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $in: ['$_id', '$$participantIds'],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  name: 1,
                  email: 1,
                },
              },
            ],
            as: 'participants',
          },
        },
        {
          $lookup: {
            from: 'messages',
            let: {
              messageId: '$lastMessageId',
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: ['$_id', '$$messageId'],
                  },
                },
              },
              {
                $lookup: {
                  from: 'users',
                  localField: 'senderId',
                  foreignField: '_id',
                  pipeline: [
                    {
                      $project: {
                        _id: 0,
                        id: '$_id',
                        name: 1,
                        email: 1,
                      },
                    },
                  ],
                  as: 'sender',
                },
              },
              {
                $set: {
                  sender: {
                    $arrayElemAt: ['$sender', 0],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  content: {
                    $cond: ['$isDeleted', null, '$content'],
                  },
                  createdAt: 1,
                  sender: 1,
                  attachments: 1,
                  type: 1
                },
              },
            ],
            as: 'lastMessage',
          },
        },
        {
          $set: {
            lastMessage: {
              $arrayElemAt: ['$lastMessage', 0],
            },
          },
        },
        {
          $project: {
            _id: 0,
            id: '$_id',
            chatKey: 1,
            workspaceId: 1,
            name: 1,
            isChannel: 1,
            lastMessage: 1,
            participants: 1,
            unreadCount: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      ]),
      this.chatModel.countDocuments({
        workspaceId: new Types.ObjectId(workspaceId),
      }),
    ]);
    return { chats, total };
  }

  async getChatsCount(workspaceId: string, userId: string) {
    return this.chatModel.countDocuments({
      workspaceId: new Types.ObjectId(workspaceId),
      participants: { $in: [new Types.ObjectId(userId)] },
    });
  }

  async getSingleChat(chatKey: string, currentUserId: string) {
    const currentUserObjectId = new Types.ObjectId(currentUserId);

    const [chat] = await this.chatModel.aggregate([
      {
        $match: {
          chatKey,
        },
      },
      {
        $lookup: {
          from: 'users',
          let: {
            participantIds: {
              $ifNull: ['$participants', []],
            },
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ['$_id', '$$participantIds'],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                name: 1,
                email: 1,
                avatar: 1,
              },
            },
          ],
          as: 'participants',
        },
      },
      {
        $lookup: {
          from: 'messages',
          let: {
            lastMessageId: '$lastMessageId',
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: ['$_id', '$$lastMessageId'],
                },
              },
            },
            {
              $lookup: {
                from: 'users',
                let: {
                  senderId: '$senderId',
                },
                pipeline: [
                  {
                    $match: {
                      $expr: {
                        $eq: ['$_id', '$$senderId'],
                      },
                    },
                  },
                  {
                    $project: {
                      _id: 0,
                      id: '$_id',
                      name: 1,
                      email: 1,
                      avatar: 1,
                    },
                  },
                ],
                as: 'sender',
              },
            },
            {
              $set: {
                sender: {
                  $arrayElemAt: ['$sender', 0],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                content: {
                  $cond: ['$isDeleted', null, '$content'],
                },
                createdAt: 1,
                sender: 1,
                attachments: 1,
              },
            },
          ],
          as: 'lastMessage',
        },
      },
      {
        $set: {
          lastMessage: {
            $arrayElemAt: ['$lastMessage', 0],
          },
        },
      },
      {
        $lookup: {
          from: 'messages',
          let: {
            currentChatKey: '$chatKey',
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {
                      $eq: ['$chatKey', '$$currentChatKey'],
                    },
                    {
                      $ne: ['$senderId', currentUserObjectId],
                    },
                    {
                      $not: [
                        {
                          $in: [
                            currentUserObjectId,
                            {
                              $ifNull: ['$readBy', []],
                            },
                          ],
                        },
                      ],
                    },
                    {
                      $eq: ['$isDeleted', false],
                    },
                  ],
                },
              },
            },
            {
              $count: 'count',
            },
          ],
          as: 'unread',
        },
      },
      {
        $set: {
          unreadCount: {
            $ifNull: [
              {
                $arrayElemAt: ['$unread.count', 0],
              },
              0,
            ],
          },
        },
      },
      {
        $project: {
          _id: 0,
          id: '$_id',
          chatKey: 1,
          workspaceId: 1,
          name: 1,
          isChannel: 1,
          lastMessage: 1,
          participants: 1,
          unreadCount: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]);

    if (!chat) {
      throw new NotFoundException('Chat not found');
    }

    return chat;
  }

  async updateLastMessage(
    chatKey: string,
    messageId: Types.ObjectId,
  ): Promise<void> {
    await this.chatModel
      .findOneAndUpdate(
        { chatKey },
        {
          lastMessageId: new Types.ObjectId(messageId),
        },
      )
      .lean();
  }

  async sendMessage(user: AuthorizedUser, dto: SendMessageDto) {
    await this.getSingleChat(dto.chatKey, user.id);

    console.log('dto: ', dto)

    const createdMsg = await this.messageModel.create({
      clientMsgId: dto.clientMsgId,
      content: dto.content,
      senderId: new Types.ObjectId(user.id),
      chatKey: dto.chatKey,
      status: MessageStatus.delivered,
      type: MessageType.user,
      mentions: (dto.mentions ?? []).map((id) => new Types.ObjectId(id)),
      attachments: dto.attachments ?? [],
    });

    await this.updateLastMessage(dto.chatKey, createdMsg._id);

    const message = await this.getMessageById(createdMsg._id.toString());
    return message;
  }

  async getChatMessages(chatKey: string) {
    const [messages, total] = await Promise.all([
      this.messageModel.aggregate([
        {
          $match: {
            chatKey,
          },
        },
        {
          $sort: {
            createdAt: 1,
          },
        },
        {
          $lookup: {
            from: 'users',
            let: {
              senderId: '$senderId',
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: ['$_id', '$$senderId'],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  name: 1,
                  email: 1,
                },
              },
            ],
            as: 'sender',
          },
        },
        {
          $set: {
            sender: {
              $arrayElemAt: ['$sender', 0],
            },
          },
        },
   
        {
          $lookup: {
            from: 'users',
            let: {
              readerIds: {
                $map: {
                  input: {
                    $ifNull: ['$readBy', []],
                  },
                  as: 'reader',
                  in: '$$reader.userId',
                },
              },
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $in: ['$_id', '$$readerIds'],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: {
                    $toString: '$_id',
                  },
                  name: 1,
                  email: 1,
                },
              },
            ],
            as: 'readBy',
          },
        },
        {
          $lookup: {
            from: 'users',
            let: {
              mentionedUserIds: {
                $ifNull: ['$mentions', []],
              },
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $in: ['$_id', '$$mentionedUserIds'],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  name: 1,
                },
              },
            ],
            as: 'mentions',
          },
        },
        {
          $lookup: {
            from: 'users',
            let: {
              addesUserIds: {
                $ifNull: ['$metadata.addeddUsers', []],
              }
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $in: ['$_id', '$$addesUserIds'],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  name: 1,
                  email: 1,
                },
              }
            ],
            as: 'addedUsers',
          }
        },
        {
          $lookup: {
            from: 'messages',
            let: {
              previousMessageId: '$prevMessageId',
            },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $eq: ['$_id', '$$previousMessageId'],
                  },
                },
              },
              {
                $lookup: {
                  from: 'users',
                  let: {
                    previousSenderId: '$senderId',
                  },
                  pipeline: [
                    {
                      $match: {
                        $expr: {
                          $eq: ['$_id', '$$previousSenderId'],
                        },
                      },
                    },
                    {
                      $project: {
                        _id: 0,
                        id: '$_id',
                        name: 1,
                        email: 1,
                      },
                    },
                  ],
                  as: 'sender',
                },
              },
              {
                $set: {
                  sender: {
                    $arrayElemAt: ['$sender', 0],
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  content: 1,
                  createdAt: 1,
                  attachments: 1,
                  isDeleted: 1,
                  sender: 1,
                },
              },
            ],
            as: 'prevMessage',
          },
        },
        {
          $set: {
            prevMessage: {
              $arrayElemAt: ['$prevMessage', 0],
            },
          },
        },
        {
          $project: {
            _id: 0,
            id: '$_id',
            content: 1,
            sender: 1,
            attachments: 1,
            readBy: 1,
            readAt: 1,
            isDeleted: 1,
            type: 1,
            isEdited: 1,
            status: 1,
            chatKey: 1,
            clientMsgId: 1,
            reactions: 1,
            mentions: 1,
            addedUsers: 1,
            prevMessage: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      ]),
      this.messageModel.countDocuments({
        chatKey,
      }),
    ]);
    return { messages, total };
  }

  async getMessageById(messageId: string) {
    const [message] = await this.messageModel.aggregate(
      this.buildMessagePipeline({
        _id: new Types.ObjectId(messageId),
      }),
    );

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    return message;
  }

  async markMessageAsRead(userId: string, payload: MessageReadPayload) {
    const updatedMessage = await this.messageModel
      .findOneAndUpdate(
        {
          chatKey: payload.chatKey,
          _id: new Types.ObjectId(payload.messageId),
        },
        {
          $addToSet: { readBy: { userId: new Types.ObjectId(userId), readAt: new Date() } },
          $set: {status: MessageStatus.read}
        },
        { returnDocument: 'after' },
      );

    if (!updatedMessage) {
      throw new NotFoundException('Message not found');
    }

    return this.getMessageById(payload.messageId);
  }

  async markAllMessagesAsRead(chatKey: string, userId: string): Promise<void> {
    const { modifiedCount } = await this.messageModel.updateMany({
      chatKey
    },
      {
        $addToSet: { readBy: new Types.ObjectId(userId) },
        $set: { status: MessageStatus.read, readAt: new Date() },
      },

    );

    if (modifiedCount !== 1) {
      throw new NotFoundException('Messages not found');
    }
  }

  async deleteMessage(msgId: string, userId: string) {
    const message = await this.messageModel.findById(msgId);
    if (!message)
      throw new NotFoundException(
        'Message not found OR has already been deleted',
      );

    if (message.senderId.toString() !== userId)
      throw new ForbiddenException(
        'Forbidden: You can only delete your own messages',
      );

    message.isDeleted = true;
    await message.save({ validateBeforeSave: false });
    return this.getMessageById(msgId);
  }

  async editMessage(messageId: string, userId: string, dto: SendMessageDto) {
    const message = await this.messageModel.findById(messageId);

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    if (message.senderId.toString() !== userId) {
      throw new ForbiddenException(
        'Forbidden: You can only edit your own messages',
      );
    }

    if (dto.content !== undefined) {
      message.content = dto.content;
    }

    if (dto.attachments !== undefined) {
      message.attachments = dto.attachments;
    }

    if (dto.mentions !== undefined) {
      message.mentions = dto.mentions.map((id) => new Types.ObjectId(id));
    }

    message.isEdited = true;

    await message.save();

    return this.getMessageById(messageId);
  }

  private buildMessagePipeline(
    match: Record<string, unknown>,
  ): PipelineStage[] {
    return [
      {
        $match: match,
      },
      {
        $lookup: {
          from: 'users',
          let: {
            senderId: '$senderId',
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: ['$_id', '$$senderId'],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                name: 1,
                email: 1,
              },
            },
          ],
          as: 'sender',
        },
      },
      {
        $set: {
          sender: {
            $arrayElemAt: ['$sender', 0],
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          let: {
            addesUserIds: {
              $ifNull: ['$metadata.addeddUsers', []],
            }
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ['$_id', '$$addesUserIds'],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                name: 1,
                email: 1,
              },
            }
          ],
          as: 'addedUsers',
        }
      },
      // {
      //   $set: {
      //     addedUsers: {
      //       $arrayElemAt: ['$addedUsers', 0],
      //     },
      //   },
      // },
      {
        $lookup: {
          from: 'users',
          let: {
            readerIds: {
              $map: {
                input: {
                  $ifNull: ['$readBy', []],
                },
                as: 'reader',
                in: '$$reader.userId',
              },
            },
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ['$_id', '$$readerIds'],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: {
                  $toString: '$_id',
                },
                name: 1,
                email: 1,
              },
            },
          ],
          as: 'readBy',
        },
      },
      {
        $lookup: {
          from: 'users',
          let: {
            mentionIds: {
              $ifNull: ['$mentions', []],
            },
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $in: ['$_id', '$$mentionIds'],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                name: 1,
              },
            },
          ],
          as: 'mentions',
        },
      },
      {
        $lookup: {
          from: 'messages',
          let: {
            previousMessageId: '$prevMessageId',
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $eq: ['$_id', '$$previousMessageId'],
                },
              },
            },
            {
              $lookup: {
                from: 'users',
                let: {
                  senderId: '$senderId',
                },
                pipeline: [
                  {
                    $match: {
                      $expr: {
                        $eq: ['$_id', '$$senderId'],
                      },
                    },
                  },
                  {
                    $project: {
                      _id: 0,
                      id: '$_id',
                      name: 1,
                      email: 1,
                    },
                  },
                ],
                as: 'sender',
              },
            },
            {
              $set: {
                sender: {
                  $arrayElemAt: ['$sender', 0],
                },
              },
            },
            {
              $project: {
                _id: 0,
                id: '$_id',
                content: 1,
                createdAt: 1,
                sender: 1,
                attachments: 1,
                isDeleted: 1,
              },
            },
          ],
          as: 'prevMessage',
        },
      },
      {
        $set: {
          prevMessage: {
            $arrayElemAt: ['$prevMessage', 0],
          },
        },
      },
      {
        $project: {
          _id: 0,
          id: '$_id',
          content: 1,
          sender: 1,
          attachments: 1,
          readBy: 1,
          readAt: 1,
          isDeleted: 1,
          isEdited: 1,
          type: 1,
          status: 1,
          clientMsgId: 1,
          addedUsers: 1,
          chatKey: 1,
          reactions: 1,
          mentions: 1,
          prevMessage: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ];
  }
}
