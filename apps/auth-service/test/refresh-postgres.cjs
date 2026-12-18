'use strict';
// Run only through run-refresh-postgres.py, which creates an isolated database.
const assert = require('node:assert/strict');
const { AuthService } = require('../dist/auth/auth.service');
const { PrismaClient } = require('../node_modules/.prisma/client');
const { JwtService } = require('@nestjs/jwt');
const bcrypt = require('bcrypt');
const db = new PrismaClient();
let hook;
const delegate = new Proxy(db.user, { get(target, key) {
  if (key === 'findUnique') return async args => {
    const row = await target.findUnique(args);
    if (hook && args.where.id) await hook();
    return row;
  };
  const value = target[key];
  return typeof value === 'function' ? value.bind(target) : value;
}});
const service = new AuthService({ user: delegate }, new JwtService({ secret: process.env.JWT_SECRET }), { publishUserRegistered: async () => {} });
const credentials = { email: 'refresh-integration@example.test', password: 'synthetic-password' };
async function main() {
  const user = await service.register(credentials.email, credentials.password);
  const first = await service.login(credentials.email, credentials.password);
  const second = await service.refresh(first.refreshToken);
  assert.equal(first.refreshToken !== second.refreshToken, true);
  assert.equal(first.refreshToken.slice(0, 72) === second.refreshToken.slice(0, 72), true);
  await assert.rejects(service.refresh(first.refreshToken));
  const third = await service.refresh(second.refreshToken);
  assert.equal(typeof third.refreshToken, 'string');
  console.log('PASS sequential rotation and replay rejection with shared bcrypt prefix');

  let count = 0, release;
  let gate = new Promise(resolve => { release = resolve; });
  hook = async () => { if (++count === 2) release(); await gate; };
  const outcomes = await Promise.allSettled([service.refresh(third.refreshToken), service.refresh(third.refreshToken)]);
  hook = undefined;
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter(result => result.status === 'rejected').length, 1);
  const winner = outcomes.find(result => result.status === 'fulfilled').value;
  await assert.rejects(service.refresh(third.refreshToken));
  console.log('PASS simultaneous database refresh has one winner');

  let observed;
  const read = new Promise(resolve => { observed = resolve; });
  gate = new Promise(resolve => { release = resolve; });
  hook = async () => { observed(); await gate; };
  const pending = service.refresh(winner.refreshToken);
  await read;
  await service.logout(winner.refreshToken);
  release();
  await assert.rejects(pending);
  hook = undefined;
  assert.equal((await db.user.findUnique({ where: { id: user.id } })).refreshTokenHash, null);
  await assert.rejects(service.refresh(winner.refreshToken));
  console.log('PASS logout clears hash and prevents racing refresh resurrection');

  const legacy = await new JwtService({ secret: process.env.JWT_REFRESH_SECRET }).signAsync({ sub: user.id, email: user.email, role: user.role }, { expiresIn: '1h' });
  const legacyHash = await bcrypt.hash(legacy, 10);
  await db.user.update({ where: { id: user.id }, data: { refreshTokenHash: legacyHash } });
  await assert.rejects(service.refresh(legacy));
  const row = await db.user.findUnique({ where: { id: user.id } });
  assert.equal(row.email, credentials.email);
  assert.equal(row.refreshTokenHash === legacyHash, true);
  const fresh = await service.login(credentials.email, credentials.password);
  await service.refresh(fresh.refreshToken);
  console.log('PASS legacy hash rejected without data loss; fresh login succeeds');
}
main().catch(() => { console.error('FAIL PostgreSQL refresh integration (details suppressed to avoid token disclosure)'); process.exitCode = 1; }).finally(() => db.$disconnect());
