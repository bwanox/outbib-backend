import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  if (process.env.EMERGENCIES_SYNTHETIC_LOCAL !== '1' || !process.env.JWT_SECRET) {
    throw new Error('Requires EMERGENCIES_SYNTHETIC_LOCAL=1 and JWT_SECRET; synthetic local use only');
  }
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3000, '127.0.0.1');
}
bootstrap();
