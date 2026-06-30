import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { User } from './schemas/user.schema';
import { Model } from 'mongoose';
import type { AuthorizedUser } from 'src/shared/types/auth-user';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<User>) {}
  async uploadAvatar(user: AuthorizedUser) {
    const existingUser = await this.userModel.findById(user.id).exec();
    if (!existingUser) throw new UnauthorizedException('Unauthorized Access');

    const updatedUser = await this.userModel
      .findByIdAndUpdate(user.id, { returnDocument: 'after' })
      .select('-password -refreshToken -__v -createdAt -updatedAt');

    return updatedUser;
  }
}
