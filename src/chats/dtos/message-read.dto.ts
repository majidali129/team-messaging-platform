import { IsMongoId, IsNotEmpty, IsString } from "class-validator";


export class MessageReadDto {

    @IsString()
    @IsNotEmpty()
    @IsMongoId({ message: 'Invalid message ID' })
    messageId: string;

    @IsString()
    @IsNotEmpty()
    @IsString({ message: 'Chat key must be a string' })
    chatKey: string;
}