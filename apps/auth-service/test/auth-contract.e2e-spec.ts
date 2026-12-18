// HTTP contract test with an in-memory Prisma substitute, not a database integration test.
import { jest, describe, beforeAll, afterAll, it, expect } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuthEventsPublisher } from '../src/events/auth-events.publisher';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

jest.mock('../src/prisma/prisma.service', () => ({ PrismaService: class PrismaService {} }));
jest.mock('../src/events/auth-events.publisher', () => ({ AuthEventsPublisher: class AuthEventsPublisher {} }));

describe('auth HTTP contract (in-memory persistence)', () => {
  let app: INestApplication;
  const users: any[] = [];
  const prisma = { user: {
    findUnique: async ({ where }: any) => users.find(u => Object.keys(where).every(k => u[k] === where[k])) || null,
    create: async ({ data }: any) => { const u = { id: 'synthetic-id', role: 'user', status: 'active', ...data }; users.push(u); return u; },
    update: async ({ where, data }: any) => { const u = users.find(x => x.id === where.id); if (!u) throw new Error('missing user'); Object.assign(u, data); return u; },
    updateMany: async ({ where, data }: any) => { const u = users.find(x => Object.keys(where).every(k => x[k] === where[k])); if (!u) return { count: 0 }; Object.assign(u, data); return { count: 1 }; },
  } };
  beforeAll(async () => {
    process.env.JWT_SECRET = 'isolated-test-only-access-secret';
    process.env.JWT_REFRESH_SECRET = 'isolated-test-only-refresh-secret';
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '15m' } })],
      controllers: [AuthController],
      providers: [AuthService, JwtAuthGuard, RolesGuard,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthEventsPublisher, useValue: { publishUserRegistered: async () => {} } }],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); delete process.env.JWT_SECRET; delete process.env.JWT_REFRESH_SECRET; });

  it('registers, rejects invalid login, authenticates, refreshes, and logs out', async () => {
    const http = request(app.getHttpServer());
    const credentials = { email: 'synthetic@example.test', password: 'synthetic-pass-123' };
    await http.post('/auth/register').send({ ...credentials, password: 'short' }).expect(400);
    const registered = await http.post('/auth/register').send(credentials).expect(201);
    expect(registered.body).toEqual({ id: 'synthetic-id', email: credentials.email, role: 'user', status: 'active' });
    await http.post('/auth/register').send(credentials).expect(409);
    await http.post('/auth/login').send({ ...credentials, password: 'incorrect-password' }).expect(401);
    await http.get('/auth/me').expect(401);
    const login = await http.post('/auth/login').send(credentials).expect(201);
    expect(typeof login.body.accessToken).toBe('string');
    expect(typeof login.body.refreshToken).toBe('string');
    const me = await http.get('/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    expect(me.body).toEqual(registered.body);
    const refreshed = await http.post('/auth/refresh').send({ refreshToken: login.body.refreshToken }).expect(201);
    expect(typeof refreshed.body.accessToken).toBe('string');
    await http.post('/auth/logout').send({ refreshToken: refreshed.body.refreshToken }).expect(201);
    await http.post('/auth/refresh').send({ refreshToken: refreshed.body.refreshToken }).expect(401);
  });
});
