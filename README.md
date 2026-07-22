# Team Collaboration API

Backend for the team collaboration platform (chat, workspaces, invites) — [NestJS](https://nestjs.com/) + MongoDB + Socket.IO.

## Stack

- NestJS 11, TypeScript
- MongoDB via Mongoose
- Socket.IO (real-time chat, presence, typing)
- JWT auth (access + refresh tokens)
- Cloudinary (file uploads), Resend (emails)

## Modules

- **auth** — sign up/in, logout, JWT access + refresh token flow
- **users** — current user profile, avatar upload
- **workspaces** — create/update/delete workspaces, members, ownership & access guards
- **chats** — DMs & group chats, messages (send/edit/delete), read receipts
- **invites** — send/preview/accept/decline workspace invites
- **events** — Socket.IO gateway for real-time chat, presence, typing
- **mails** — transactional emails (invites, etc.) via Resend
- **cloudinary** — signed upload support for file/avatar attachments

## Getting started

```bash
pnpm install
cp .env.example .env   # fill in the values below
pnpm start:dev
```

Server starts on `http://localhost:<PORT>` (default `8000`).

## Environment variables

| Variable | Description |
|---|---|
| `PORT` | HTTP server port |
| `DB_URI` | MongoDB connection string |
| `ACCESS_TOKEN_SECRET` / `ACCESS_TOKEN_EXPIRY` | JWT access token secret + expiry |
| `REFRESH_TOKEN_SECRET` / `REFRESH_TOKEN_EXPIRY` | JWT refresh token secret + expiry |
| `DEFAULT_LIMIT` / `DEFAULT_PAGE` | Default pagination values |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary credentials for file uploads |
| `RESEND_API_KEY` | Resend API key for transactional emails |
| `CLIENT_URL` | Client app base URL, used in email links (e.g. invites) |

## Scripts

| Command | Description |
|---|---|
| `pnpm start:dev` | Run with hot reload |
| `pnpm build` | Production build |
| `pnpm start:prod` | Run the production build |
| `pnpm lint` | Lint and autofix |
| `pnpm test` / `test:e2e` / `test:cov` | Unit / e2e / coverage tests |
