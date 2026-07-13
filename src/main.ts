import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import cookieParser from 'cookie-parser';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { TransformInterceptor } from './shared/interceptors/transform.interceptor';
import { HttpExceptionFilter } from './shared/filters/http-exception.filter';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = new ConfigService();
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      stopAtFirstError: true,
      exceptionFactory(errors) {
        const formatedErrors = errors.reduce(
          (acc, err) => {
            acc[err.property] = Object.values(err.constraints!);
            return acc;
          },
          {} as Record<string, string | string[]>,
        );

        return new BadRequestException({
          message: 'Validation_failed',
          errors: formatedErrors,
        });
      },
    }),
  );

  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());

  app.enableCors({
    origin: 'https://teams-messaging-client.majidaliofficial129.workers.dev',
    credentials: true,
  });
  await app.listen(process.env.PORT ?? 8000);
}
bootstrap();
