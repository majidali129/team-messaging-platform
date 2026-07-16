import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { MailsModule } from './mails/mails.module';
import { InvitesModule } from './invites/invites.module';
import { ChatsModule } from './chats/chats.module';
import { EventsModule } from './events/events.module';
import {EventEmitterModule} from '@nestjs/event-emitter'
import { CloudinaryModule } from './cloudinary/cloudinary.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    CacheModule.register({ isGlobal: true }),
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(process.env.DB_URI!, {
      dbName: 'team-messaging-platform',
    }),
    UsersModule,
    AuthModule,
    WorkspacesModule,
    MailsModule,
    InvitesModule,
    ChatsModule,
    EventsModule,
    CloudinaryModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
