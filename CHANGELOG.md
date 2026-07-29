# Changelog

All notable changes to the **Team Collaboration API** are documented in this file.

### Added

- Real-time `chat:created` event when a new DM or group channel is created, broadcast to workspace members and newly added participants
- Real-time `chat:participants:added` event when members are added to an existing group, including the system message payload
- Workspace room lookup helper for socket broadcasts tied to a workspace ID
- Cloudinary signed uploads via `/auto/upload` so images, videos, and PDFs are detected automatically

### Changed

- Socket gateway now emits participant and chat-creation events to the workspace room and directly to target user sockets, not only to chat rooms that may not exist yet
- Participant socket room joins happen after notifications are sent so delivery is not blocked by join errors
- `CHAT_PARTICIPANTS_ADDED` internal events now include `workspaceId` for client-side cache invalidation

### Fixed

- Socket lookup on the `/chats` namespace (incorrect `.sockets.sockets` access caused runtime errors during chat creation sync)
- Tab visibility presence tracking uses per-socket visibility state instead of user ID

---

## [0.0.1] — Initial release

### Added

#### Auth
- Email and password sign-up and sign-in
- JWT access and refresh token flow
- Logout and token refresh endpoints
- Auth guards for protected routes

#### Users
- Current user profile endpoint
- Avatar upload via Cloudinary

#### Workspaces
- Create, read, update, and delete workspaces
- Workspace membership with owner and member roles
- List workspaces for the authenticated user
- Remove members from a workspace
- Workspace-scoped access guards

#### Invites
- Send workspace invites by email with role assignment
- Public invite preview endpoint for landing-page onboarding
- Accept or decline invites with email verification
- List sent and received invites

#### Chats
- Direct messages (1:1) and group channels within a workspace
- Send, edit, and delete messages
- Message read receipts and mark-all-read support
- System messages for channel events (welcome, participants added)
- File attachments stored via Cloudinary
- Paginated message history with sender and read-by aggregation

#### Real-time (Socket.IO — `/chats` namespace)
- Authenticated socket connections via JWT
- Auto-join workspace rooms and all user chat rooms on connect
- Message send, edit, delete, and read receipt events
- Typing indicators
- Online/offline presence with tab visibility (hidden tab = offline)
- Presence snapshot on connect
- Invite accepted and member removed workspace broadcasts
- Dynamic chat room joins when participants are added

#### Infrastructure
- MongoDB persistence via Mongoose
- Transactional emails via Resend (invite links, notifications)
- Cloudinary signed upload signature generation
- Global HTTP exception filter with consistent error responses
- Environment-based configuration
