import { Controller, Get, HttpStatus, Post, UploadedFile, UseGuards, UseInterceptors, Body } from "@nestjs/common";
import { CloudinaryService } from "./cloudinary.service";
import { FileInterceptor } from "@nestjs/platform-express";
import { AuthGuard } from "src/shared/guards/auth.guard";
import { User } from "src/shared/decorators/user.decorator";
import type { AuthorizedUser } from "src/shared/types/auth-user";
import { GetSignedSignatureDto } from "./dtos/get-signed-signature.dto";


@Controller('cloudinary')
export class CloudinaryController {
    constructor(private readonly cloudinaryService: CloudinaryService){}

    @Post('uploads/avatar')
    @UseInterceptors(FileInterceptor('file'))
    async uploadImage(@UploadedFile() file: Express.Multer.File){
       const result =  await this.cloudinaryService.uploadFile(file)
       console.log('Upload_Result: ', result)
       return {
           statusCode: HttpStatus.OK,
        message: 'Image uploaded successfully',
        data: result
       }
    }

    @UseGuards(AuthGuard)
    @Post('generate-signature')
    async generateSignature(@User() user: AuthorizedUser,@Body() dto: GetSignedSignatureDto) {
        const signatureData = this.cloudinaryService.generateSignature(user, dto);
        return {
            statusCode: HttpStatus.OK,
            message: 'Signature generated successfully',
            data: signatureData
        }
    }
}