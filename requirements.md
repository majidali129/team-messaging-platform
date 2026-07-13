# Advanced NestJS Assignment – Real-time Team Messaging & Alert Platform

## Objective

Build a production-style real-time messaging API using **NestJS**, **MongoDB**, **WebSockets (Socket.io)**, and the existing **JWT authentication system**.

This assignment focuses entirely on real-time engineering:

- Sockets
- Gateways
- Presence
- Live communication patterns

Areas not yet covered in previous assignments.

The scope is intentionally limited to core real-time chat functionality. Other planned modules such as file processing queues, webhooks, and advanced scaling are out of scope for this part and will follow in later parts once this foundation is reviewed.

---

## Tech Stack Requirements

- NestJS
- TypeScript
- MongoDB + Mongoose
- Socket.io
  - `@nestjs/websockets`
  - `@nestjs/platform-socket.io`

- JWT Authentication existing implementation
- Class Validator
- Multer file messages
- Git + GitHub

---

# Project Title

## Buzz — Real-time Team Messaging & Alert Platform

### Part 1: Core Chat

A backend system where:

- Authenticated users can create and join workspaces
- Users can chat in group rooms/channels and in one-to-one direct messages
- Messages can be text or files upload + download
- Users can be tagged/mentioned inside messages
- Users can see who is online in real time
- Everything updates live over WebSockets with no polling

---

# Required Folder Structure

```txt
src/
│
├── auth/              existing — reused, not rebuilt
├── users/
├── workspaces/
├── channels/
├── messages/
├── presence/
├── uploads/
├── gateway/
│   └── chat.gateway.ts
├── common/
│   ├── guards/
│   ├── decorators/
│   ├── filters/
│   ├── interceptors/
│   └── pipes/
│
├── config/
├── database/
└── main.ts
```

---

# Features & Requirements

## 1. Authentication Reused

No new authentication work is required. The existing JWT auth system must be reused.

### Additional Requirement

WebSocket handshake must be authenticated using the existing JWT.

The token can be passed through:

- Handshake auth payload
- Query parameter

The token must be verified once on connection.

Unauthenticated socket connections must be rejected.

---

# 2. Workspaces Module

## Workspace Schema

```ts
{
  name: string;
  ownerId: ObjectId;
  members: ObjectId[];
}
```

## Endpoints

| Method | Endpoint                  | Description           |
| ------ | ------------------------- | --------------------- |
| POST   | `/workspaces`             | Create workspace      |
| GET    | `/workspaces`             | Get user's workspaces |
| GET    | `/workspaces/:id`         | Get single workspace  |
| POST   | `/workspaces/:id/members` | Add member by ID      |

---

# 3. Channels Module Group Chats

## Channel Schema

```ts
{
  name: string;
  workspaceId: ObjectId;
  members: ObjectId[];
  isPrivate: boolean;
}
```

## Endpoints

| Method | Endpoint                 | Description                   |
| ------ | ------------------------ | ----------------------------- |
| POST   | `/channels`              | Create channel in a workspace |
| GET    | `/channels?workspaceId=` | List channels in workspace    |
| GET    | `/channels/:id`          | Get single channel            |
| POST   | `/channels/:id/members`  | Add member by ID              |

## Real-time Behavior

- Joining a channel joins the corresponding Socket.io room using `channelId`
- Leaving removes the socket from that room
- Room membership is managed entirely by ID

---

# 4. Direct Messages 1:1 Chats

A direct message thread is identified by a deterministic key built from the two participant IDs.

The two participant IDs must be:

1. Sorted
2. Joined into one deterministic thread key

No separate "create DM" step is required.

Sending a message to a user by ID creates the thread room if it does not already exist.

Each user only ever joins DM rooms they are a participant in.

---

# 5. Messages Module

## Message Schema

```ts
{
  content?: string;
  status:  'delivered' | 'pending' | 'read' | 'unRead';
  readBy?: ObjectId | Array<ObjecId>;
  readAt: Date;
  type: 'text' | 'file';
 attachment?: {url: string, type: string, name: string}
  senderId: ObjectId;
  conversationId: ObjectId;
  prevMessageId?: ObjectId;
  mentions: ObjectId[] | []
  isDeleted: boolean;
  isEdited: boolean;
  reactions?: string[]
  createdAt: Date;
  updatedAt: Date;
}
```

## Requirements

- Support text messages
- Support file messages upload + downloadable file URL
- Support `@mention` of a user inside message content
- Mentions must be parsed and stored as `mentions: ObjectId[]`
- Mentioned users receive a real-time event regardless of whether they are actively viewing that channel
- Messages must be persisted to MongoDB
- Messages must also be emitted live over the socket connection to all members of the room
- Support fetching paginated message history for a channel or DM thread

## REST Endpoints

REST is only for history/fetch. Sending messages must happen over WebSockets.

| Method | Endpoint                            | Description                       |
| ------ | ----------------------------------- | --------------------------------- |
| GET    | `/messages?channelId=&page=&limit=` | Paginated channel message history |
| GET    | `/messages/dm/:userId?page=&limit=` | Paginated DM history with a user  |

## WebSocket Events

| Event             | Direction       | Description                           |
| ----------------- | --------------- | ------------------------------------- |
| `message:send`    | client → server | Send a text or file message           |
| `message:receive` | server → client | Broadcast new message to room members |
| `mention:notify`  | server → client | Notify a specifically mentioned user  |

---

# 6. File Messages Upload & Download

## Requirements

- Use Multer for file message uploads
- Validate file type
- Validate file size
- Provide a download/stream endpoint for file messages

## Endpoints

| Method | Endpoint                | Description                          |
| ------ | ----------------------- | ------------------------------------ |
| POST   | `/uploads/message-file` | Upload a file to attach to a message |
| GET    | `/uploads/:fileId`      | Download/stream the uploaded file    |

---

# 7. Presence

## Requirements

- Track online/offline status per user in real time
- On socket connect, mark user online and broadcast to relevant workspaces
- On socket disconnect, mark user offline and broadcast to relevant workspaces
- Maintain presence in-memory for this part

Example:

```ts
Map<userId, socketId[]>;
```

No external infrastructure is required for presence at this scale.

## WebSocket Events

| Event              | Direction       | Description                                   |
| ------------------ | --------------- | --------------------------------------------- |
| `presence:online`  | server → client | A user came online                            |
| `presence:offline` | server → client | A user went offline                           |
| `presence:list`    | client → server | Request current online members of a workspace |

---

# 8. Typing Indicator Bonus

Optional if time allows.

| Event          | Direction              | Description         |
| -------------- | ---------------------- | ------------------- |
| `typing:start` | client → server → room | User started typing |
| `typing:stop`  | client → server → room | User stopped typing |

---

# NestJS & Socket.io Best Practices to Follow

- Use one `ChatGateway` with a clearly defined namespace
- Do not scatter gateway logic across multiple modules
- Use `WsException` for socket-level error handling
- Do not use raw `throw` for socket errors
- Use a `WsAuthGuard` that mirrors the existing HTTP `AuthGuard`
- Authenticate socket connections using JWT
- Keep the gateway thin
- Gateway methods should call services
- No business logic should live inside `@SubscribeMessage()` handlers
- Use DTOs and `ValidationPipe` on incoming socket payloads
- Follow the same validation standards used for REST APIs
- Use Socket.io rooms through `socket.join(roomId)` for all broadcast targeting
- Never loop over all connected sockets manually for room-level broadcasts
- Clean up listeners and presence state properly on `handleDisconnect`

---

# Out of Scope For Part 1

The following were discussed but are explicitly excluded from Part 1 to keep delivery fast and focused:

- Redis Pub/Sub
- Multi-instance scaling
- Webhooks incoming/outgoing
- Background job queues BullMQ
- Rate limiting
- Compression
- API versioning
- Response serialization
- Frontend UI build-out
- Cloud file storage such as S3

A minimal test UI for manual verification is acceptable, but not a deliverable.

These topics will be proposed as Part 2 and Part 3 once this part is reviewed.

---

# Evaluation Criteria

| Area                               | Marks |
| ---------------------------------- | ----: |
| WebSocket Gateway Architecture     |    20 |
| Real-time Messaging Channels + DMs |    20 |
| Presence Implementation            |    15 |
| File Message Upload/Download       |    10 |
| Mentions Handling                  |    10 |
| MongoDB Schema & Relationships     |    10 |
| Code Quality & Best Practices      |    10 |
| Total                              |    95 |

---

# Submission Requirements

Submit the following:

- GitHub Repository
- `README.md`
- `.env.example`
- Short demo
  - Screen recording or screenshots showing:
    - Two clients chatting live
    - Presence updating
    - File sent/downloaded
    - Mention notification triggered

- Database Schema Explanation

---

# README Must Include

The `README.md` must include:

- Setup steps
- Environment variables
- WebSocket connection instructions
  - Namespace
  - Auth handshake

- Sample socket events with payload examples
- REST endpoints for history/uploads
- Folder structure

---

# Deadline

To be completed as soon as possible.

Target duration:

```txt
3 days
```

---

# Learning Goals

By completing this assignment, the goal is to understand:

- NestJS WebSocket Gateways and Socket.io integration
- Authenticating WebSocket connections with existing JWT
- Room-based broadcast patterns
- Real-time presence tracking
- Designing MongoDB schemas for chat systems
- Mixing REST history/uploads with WebSocket live events in one system
- NestJS and Socket.io best practices for clean, maintainable real-time architecture
