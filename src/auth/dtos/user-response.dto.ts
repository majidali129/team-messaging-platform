import { UserDocument } from 'src/users/schemas/user.schema';

export class UserResponseDto {
  id: string;
  name: string;
  email: string;
  avatar?: {
    url: string;
    publicId: string;
  };
  constructor(user: UserDocument) {
    this.id = user._id.toString();
    this.name = user.name;
    this.email = user.email;
    this.avatar = user.avatar;
  }
}
