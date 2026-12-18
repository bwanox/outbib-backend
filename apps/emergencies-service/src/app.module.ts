import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AppController } from './app.controller';
import { EmergencyService } from './emergency/emer.service';
import { PrismaService } from '../prisma/prisma.service';
import { LocalJwtGuard } from './auth/jwt-auth';

@Module({ imports: [JwtModule.register({})], controllers: [AppController], providers: [EmergencyService, PrismaService, LocalJwtGuard] })
export class AppModule {}
