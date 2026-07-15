import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { User } from './schemas/user.schema';
import { Model } from 'mongoose';
import type { AuthorizedUser } from 'src/shared/types/auth-user';
import { normalizeItem } from 'src/shared/utils/normalize-response';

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

  async getCurrentUser(user: AuthorizedUser) {
    const currentUser = await this.userModel.findById(user.id).select('-password -refreshToken -__v -createdAt -updatedAt').lean().exec();
    if (!currentUser) throw new UnauthorizedException('Unauthorized Access');
    return normalizeItem(currentUser);
  }

  async findById(id: string) {
    const user = await this.userModel.findById(id).select('name email createdAt').lean().exec();
    if (!user) throw new NotFoundException('User not found');
    return normalizeItem(user);
  }
}