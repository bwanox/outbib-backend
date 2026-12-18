import { describe, beforeEach, afterEach, it, expect } from '@jest/globals';
import { AuthService } from './auth.service';
import { JwtService } from '@nestjs/jwt';

describe('refresh concurrency', () => {
  let user: any;
  let service: AuthService;
  let afterRead: (() => Promise<void>) | undefined;
  const prisma = { user: {
    findUnique: async () => { const snapshot = { ...user }; if (afterRead) await afterRead(); return snapshot; },
    update: async ({ data }: any) => { Object.assign(user, data); return { ...user }; },
    updateMany: async ({ where, data }: any) => {
      if (user.id !== where.id || user.refreshTokenHash !== where.refreshTokenHash || (where.status && user.status !== where.status)) return { count: 0 };
      Object.assign(user, data); return { count: 1 };
    },
  } };
  beforeEach(() => {
    process.env.JWT_SECRET = 'synthetic-access-secret';
    process.env.JWT_REFRESH_SECRET = 'synthetic-refresh-secret';
    user = { id: 'synthetic-id', email: 'synthetic@example.test', role: 'user', status: 'active' };
    afterRead = undefined;
    service = new AuthService(prisma as any, new JwtService({ secret: process.env.JWT_SECRET }), {} as any);
  });
  afterEach(() => { delete process.env.JWT_SECRET; delete process.env.JWT_REFRESH_SECRET; });

  it('rejects replay of a refresh token immediately after rotation', async () => {
    const bcrypt = await import('bcrypt');
    user.passwordHash = await bcrypt.hash('synthetic-password', 10);
    const first = await service.login(user.email, 'synthetic-password');
    const second = await service.refresh(first.refreshToken);
    expect(first.refreshToken !== second.refreshToken).toBe(true);
    let rejected = false;
    try { await service.refresh(first.refreshToken); } catch { rejected = true; }
    expect(rejected).toBe(true);
  });

  it('rejects legacy bcrypt refresh hashes and permits a fresh login', async () => {
    const bcrypt = await import('bcrypt');
    user.passwordHash = await bcrypt.hash('synthetic-password', 10);
    const jwt = new JwtService({ secret: process.env.JWT_REFRESH_SECRET });
    const legacy = await jwt.signAsync({ sub: user.id, email: user.email, role: user.role }, { expiresIn: '1h' });
    user.refreshTokenHash = await bcrypt.hash(legacy, 10);
    let rejected = false;
    try { await service.refresh(legacy); } catch { rejected = true; }
    expect(rejected).toBe(true);
    const fresh = await service.login(user.email, 'synthetic-password');
    expect(typeof (await service.refresh(fresh.refreshToken)).refreshToken).toBe('string');
  });

  it('allows only one concurrent refresh of the same stored session', async () => {
    const bcrypt = await import('bcrypt');
    user.passwordHash = await bcrypt.hash('synthetic-password', 10);
    const token = (await service.login(user.email, 'synthetic-password')).refreshToken;
    let reads = 0; let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    afterRead = async () => { if (++reads === 2) release(); await gate; };
    const results = await Promise.allSettled([service.refresh(token), service.refresh(token)]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(1);
  });

  it('does not resurrect a session logged out after refresh reads it', async () => {
    const bcrypt = await import('bcrypt');
    user.passwordHash = await bcrypt.hash('synthetic-password', 10);
    const token = (await service.login(user.email, 'synthetic-password')).refreshToken;
    let release!: () => void; let observed!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const read = new Promise<void>(resolve => { observed = resolve; });
    afterRead = async () => { observed(); await gate; };
    const refreshing = service.refresh(token);
    await read;
    await service.logout(token);
    release();
    await expect(refreshing).rejects.toThrow();
    expect(user.refreshTokenHash).toBeNull();
  });
});
