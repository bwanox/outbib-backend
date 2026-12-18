import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateEmerDto, EmergencyStatusDto } from '../dto/create-emer.dto';

@Injectable()
export class EmergencyService {
  constructor(private readonly prisma: PrismaService) {}
  async CreateEmer(userId: string, dto: CreateEmerDto) {
    return this.prisma.emergency.create({ data: {
      userId, status: EmergencyStatusDto.ACTIVE, type: dto.type,
      title: dto.title, message: dto.message, latitude: dto.latitude, longitude: dto.longitude,
    } });
  }
}
