import 'multer';
import {
  Controller,
  Get,
  HttpStatus,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { User } from 'src/shared/decorators/user.decorator';
import { AuthGuard } from 'src/shared/guards/auth.guard';
import type { AuthorizedUser } from 'src/shared/types/auth-user';
import { UsersService } from './users.service';

@UseGuards(AuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly userService: UsersService) {}

  @Post('/upload-avatar')
  @UseInterceptors(FileInterceptor('avatar'))
  async uploadAvatar(@User() user: AuthorizedUser) {
    const updatedUser = await this.userService.uploadAvatar(user);
    return {
      statusCode: HttpStatus.CREATED,
      message: 'Avatar uploaded successfully',
      data: updatedUser,
    };
  }

  @Get('/current-user')
  async getCurrentUser(@User() user: AuthorizedUser) {
    const currentUser = await this.userService.getCurrentUser(user);
    return {
      statusCode: HttpStatus.OK,
      message: 'Current user fetched successfully',
      data: currentUser,
    };
  }
}
