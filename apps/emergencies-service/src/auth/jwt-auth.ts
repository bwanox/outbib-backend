import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class LocalJwtGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const authorization = req.headers.authorization;
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) throw new UnauthorizedException();
    try {
      const payload = await this.jwt.verifyAsync(authorization.slice(7), { secret: process.env.JWT_SECRET, algorithms: ['HS256'] });
      if (typeof payload.sub !== 'string' || !payload.sub.trim()) throw new Error('missing subject');
      req.user = payload;
      return true;
    } catch { throw new UnauthorizedException(); }
  }
}
