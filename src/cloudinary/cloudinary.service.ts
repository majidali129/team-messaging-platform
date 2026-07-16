import { Injectable } from '@nestjs/common';
import { CloudinaryResponse } from './cloudinary-response';
import { v2 as cloudinary } from 'cloudinary';
import streamifier from 'streamifier'
import { AuthorizedUser } from 'src/shared/types/auth-user';
import { GetSignedSignatureDto } from './dtos/get-signed-signature.dto';

@Injectable()
export class CloudinaryService {
async uploadFile (file: Express.Multer.File): Promise<CloudinaryResponse> {
    return new Promise<CloudinaryResponse>((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream( {
            folder: 'teams-messaging/avatars',
            resource_type: 'image'
        }, (error,result) => {
            if(error) return reject(error)
            resolve(result as CloudinaryResponse);
        })
       
        streamifier.createReadStream(file.buffer).pipe(uploadStream)
    });
};

generateSignature(user: AuthorizedUser, dto: GetSignedSignatureDto){
    const timestamp = Math.floor(new Date().getTime() / 1000);
    const paramsToSign = {
        timestamp,
        folder: `${dto.folderName}/${user.id}-${user.email.split('@')[0]}`,
        invalidate: true,
    };

    const signature = cloudinary.utils.api_sign_request(paramsToSign, process.env.CLOUDINARY_API_SECRET!);
    return {
        signature,
        timestamp,
        uploadUrl: process.env.CLOUDINARY_UPLOAD_URL!,
        cloudName: process.env.CLOUDINARY_CLOUD_NAME!,
        folder: paramsToSign.folder,
        apiKey: process.env.CLOUDINARY_API_KEY!,
    }
}
}
