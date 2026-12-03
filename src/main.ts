import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { EnvironmentVariables } from './config/environment-variables';
import { randomUUID } from 'node:crypto';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('API de pagamentos - GTM Holdings')
    .setDescription('API de pagamentos integrada ao gateway Juntos Se Faz')
    .setVersion('0.1.0')
    .addServer('http://localhost:3000', 'Local')
    .addServer('https://staging.example.com', 'Staging')
    .build();
  SwaggerModule.setup(
    'docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  const config =
    app.get<ConfigService<EnvironmentVariables, true>>(ConfigService);
  app.enableCors();
  app.enableShutdownHooks();

  app.use((req: any, res: any, next: () => void) => {
    const requestId =
      (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  });

  app.useLogger(new Logger());

  app.use((req: any, res: any, next: () => void) => {
    res.on('finish', () => {
      Logger.log(
        JSON.stringify({
          event: 'http_request',
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
        }),
      );
    });
    next();
  });

  await app.listen(config.get('PORT', { infer: true }));
}

bootstrap();
