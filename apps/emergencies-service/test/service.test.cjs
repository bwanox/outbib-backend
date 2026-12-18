require('ts-node').register({ transpileOnly: true, project: __dirname + '/../tsconfig.json' });
require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EmergencyService } = require('../src/emergency/emer.service');

test('a failed persistence operation is propagated', async () => {
  const service = new EmergencyService({ emergency: { create: async () => { throw new Error('database unavailable'); } } });
  await assert.rejects(service.CreateEmer('synthetic-user', {type:'GENERAL', title:'synthetic', latitude:0, longitude:0}), /database unavailable/);
});
