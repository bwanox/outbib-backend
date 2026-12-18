import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class ReadOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const method = context.switchToHttp().getRequest().method;
    if (process.env.DOCTORS_READ_ONLY === 'true' && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      throw new ForbiddenException('Doctor directory is read-only');
    }
    return true;
  }
}
