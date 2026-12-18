require('ts-node').register({ transpileOnly: true, project: __dirname + '/../tsconfig.json' });
require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AppController } = require('../src/app.controller');

test('uses authenticated subject and returns saved record without claiming notification', async () => {
  const dto = { type: 'GENERAL', title: 'synthetic', latitude: 0, longitude: 0 };
  const record = { id: 'synthetic-id', userId: 'synthetic-user' };
  let args;
  const controller = new AppController({ CreateEmer: async (...a) => { args = a; return record; } });
  const result = await controller.AddEmerg({ user: { sub: 'synthetic-user' } }, dto);
  assert.deepEqual(args, ['synthetic-user', dto]);
  assert.deepEqual(result, { mode: 'synthetic-local-only', notificationSent: false, record });
});

test('propagates database failure', async () => {
  const controller = new AppController({ CreateEmer: async () => { throw new Error('db down'); } });
  await assert.rejects(controller.AddEmerg({ user: { sub: 'synthetic-user' } }, { type: 'GENERAL', title: 'synthetic', latitude: 0, longitude: 0 }), /db down/);
});
