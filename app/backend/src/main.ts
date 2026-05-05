import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { join } from 'path';
import { AppModule } from './app.module';

const express = require('express');

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: false });
  const host = String(process.env.APP_HOST || '0.0.0.0');
  const port = Number(process.env.APP_PORT || 7241);
  const corsOrigins = String(process.env.APP_CORS_ORIGIN || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins.length ? corsOrigins : true,
    credentials: true
  });
  app.use(express.json({ limit: '10mb' }));
  app.use('/static', express.static(join(__dirname, '..', '..', 'data')));
  app.setGlobalPrefix('api/v1');

  await app.listen(port, host);
}

void bootstrap();
