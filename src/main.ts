import { spanishValidationExceptionFactory } from './shared/validation/spanish-validation';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './shared/filters/http-exception.filter';
import { parseCorsOrigins } from './config/cors-origin';
import { cookieOriginGuard } from './shared/security/cookie-origin-guard';
import { createOpenApiConfig } from './openapi/openapi.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const configService = app.get(ConfigService);

  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.use(cookieParser());
  const corsOrigins = parseCorsOrigins(
    configService.getOrThrow<string>('CORS_ORIGIN'),
  );
  app.enableCors({ origin: corsOrigins, credentials: true });
  app.use(
    cookieOriginGuard(corsOrigins, [
      configService.getOrThrow<string>('ACCESS_TOKEN_COOKIE_NAME'),
      configService.getOrThrow<string>('REFRESH_TOKEN_COOKIE_NAME'),
    ]),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: spanishValidationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  if (configService.get<boolean>('SWAGGER_ENABLED')) {
    const swaggerDocument = SwaggerModule.createDocument(
      app,
      createOpenApiConfig(),
    );
    SwaggerModule.setup('docs', app, swaggerDocument);
  }

  await app.listen(configService.getOrThrow<number>('PORT'));
}

void bootstrap();
