// Real loopback NATS/JetStream contract smoke test; no database is involved.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const { createRequire } = require('node:module');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const authRequire = createRequire(path.join(root, 'apps/auth-service/package.json'));
const { connect, JSONCodec } = authRequire('nats');
const { AuthEventsPublisher } = require('../apps/auth-service/dist/events/auth-events.publisher');
const { EventNames } = authRequire('@outbib/contracts');
const bin = process.env.NATS_SERVER_BIN;
if (!bin) throw new Error('Set NATS_SERVER_BIN to a local nats-server binary');
let server;
let nc;
(async () => {
  const reservation = net.createServer();
  await new Promise((resolve, reject) => reservation.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const store = fs.mkdtempSync(path.join(os.tmpdir(), 'outbib-nats-'));
  server = spawn(bin, ['-a', '127.0.0.1', '-p', String(port), '-js', '-sd', store], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) {
      if (server.exitCode !== null) throw new Error('Isolated NATS server exited before startup');
      try { nc = await connect({ servers: `127.0.0.1:${port}`, maxReconnectAttempts: 0, timeout: 200 }); break; }
      catch { await new Promise(r => setTimeout(r, 100)); }
    }
    if (!nc) throw new Error('NATS did not start on loopback');
    const jsm = await nc.jetstreamManager();
    await jsm.streams.add({ name: 'OUTBIB_EVENTS', subjects: ['outbib.>'], storage: 'memory' });
    const sub = await nc.jetstream().pullSubscribe(EventNames.AuthUserRegisteredV1, { config: { durable_name: 'contract-smoke', ack_policy: 'explicit' } });
    process.env.NATS_URL = `nats://127.0.0.1:${port}`;
    delete process.env.NATS_DISABLED;
    await new AuthEventsPublisher().publishUserRegistered({ userId: 'synthetic-id', email: 'person@example.test', role: 'user', status: 'active' });
    sub.pull({ batch: 1, expires: 3000 });
    const result = await Promise.race([(async () => { for await (const m of sub) { m.ack(); return JSONCodec().decode(m.data); } })(), new Promise((_, reject) => setTimeout(() => reject(new Error('timed out waiting for event')), 4000))]);
    assert.equal(result.eventName, EventNames.AuthUserRegisteredV1);
    assert.deepEqual(result.payload, { userId: 'synthetic-id', email: 'person@example.test', role: 'user', status: 'active' });
    console.log('Real NATS JetStream received auth registration envelope; no database tested');
  } finally { if (nc) await nc.close(); if (server) { server.kill(); await new Promise(resolve => server.once('exit', resolve)); } fs.rmSync(store, { recursive: true, force: true }); }
})().then(() => process.exit(0), e => { console.error(e.message); process.exit(1); });
