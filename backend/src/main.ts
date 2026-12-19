import { ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import * as path from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api');

  const httpAdapter = app.getHttpAdapter();
  const statusHandler = (_req: unknown, res: { json: (body: Record<string, string>) => void }) => {
    res.json({
      name: 'FUTA Digital Past Questions API',
      status: 'running',
    });
  };
  httpAdapter.get('/', statusHandler);
  httpAdapter.get('/api', statusHandler);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  app.enableCors({
    origin: [frontendUrl, 'http://localhost:3000'],
    credentials: true,
  });

  // Serve local uploads folder in dev mode when Cloudinary is not configured
  app.useStaticAssets(path.join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  logger.log(`FUTA DigitalPQ Backend API running on http://localhost:${port}/api`);
}

bootstrap();
