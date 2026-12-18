import { ForbiddenException, ExecutionContext } from '@nestjs/common';
import { ReadOnlyGuard } from './read-only.guard';

describe('ReadOnlyGuard', () => {
  const context = (method: string) => ({ switchToHttp: () => ({ getRequest: () => ({ method }) }) }) as ExecutionContext;
  afterEach(() => { delete process.env.DOCTORS_READ_ONLY; });
  it('blocks mutations but allows directory reads when enabled', () => {
    process.env.DOCTORS_READ_ONLY = 'true';
    const guard = new ReadOnlyGuard();
    expect(guard.canActivate(context('GET'))).toBe(true);
    expect(() => guard.canActivate(context('POST'))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(context('PATCH'))).toThrow(ForbiddenException);
  });
});
