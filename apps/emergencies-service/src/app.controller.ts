import { Body, Controller, Post, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { CreateEmerDto, Type } from './dto/create-emer.dto';
import { EmergencyService } from './emergency/emer.service';
import { LocalJwtGuard } from './auth/jwt-auth';

@Controller()
export class AppController {
  constructor(private readonly service: EmergencyService) {}

  @Post('Emergency')
  @UseGuards(LocalJwtGuard)
  async AddEmerg(@Req() req: { user: { sub: string } }, @Body() dto: CreateEmerDto) {
    if (!dto || !Object.values(Type).includes(dto.type) || typeof dto.title !== 'string' || !dto.title.trim() || dto.title.length > 200 ||
        (dto.message !== undefined && (typeof dto.message !== 'string' || dto.message.length > 2000)) ||
        typeof dto.latitude !== 'number' || !Number.isFinite(dto.latitude) || Math.abs(dto.latitude) > 90 ||
        typeof dto.longitude !== 'number' || !Number.isFinite(dto.longitude) || Math.abs(dto.longitude) > 180) {
      throw new BadRequestException('Invalid synthetic record');
    }
    const record = await this.service.CreateEmer(req.user.sub, dto);
    return { mode: 'synthetic-local-only', notificationSent: false, record };
  }
}
