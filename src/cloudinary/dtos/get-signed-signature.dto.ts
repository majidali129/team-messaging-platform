import { IsNotEmpty, IsString } from 'class-validator'

export class GetSignedSignatureDto {
    @IsString()
    @IsNotEmpty({ message: 'Folder is required' })
    folderName: string;
}