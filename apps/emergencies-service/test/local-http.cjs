// Synthetic-only checks against an already running local service and isolated DB.
const { sign } = require('jsonwebtoken');
const assert = require('node:assert/strict');
const secret = process.env.JWT_SECRET;
if (!secret) throw Error('JWT_SECRET required');
const url = 'http://127.0.0.1:18088/Emergency';
const dto = { type:'GENERAL', title:'synthetic test record', latitude:0, longitude:0 };
async function post(token, body = dto) {
  const response = await fetch(url, { method:'POST', headers: { 'Content-Type':'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  return [response.status, await response.json()];
}
(async () => {
  assert.equal((await post(null))[0], 401);
  assert.equal((await post('invalid'))[0], 401);
  const token = sub => sign({sub}, secret, {algorithm:'HS256', expiresIn:'5m'});
  assert.equal((await post(token('synthetic-a'), {...dto, latitude:100}))[0], 400);
  for (const sub of ['synthetic-a', 'synthetic-b']) {
    const [status, body] = await post(token(sub));
    assert.equal(status, 201);
    assert.equal(body.mode, 'synthetic-local-only');
    assert.equal(body.notificationSent, false);
    assert.equal(body.record.userId, sub);
    assert.equal(body.record.status, 'ACTIVE');
    assert.ok(body.record.id);
    console.log(`201 synthetic record id=${body.record.id} sub=${sub}, notificationSent=false`);
  }
  console.log('Missing/invalid JWT: 401; invalid coordinates: 400');
})().catch(e => { console.error(e); process.exitCode=1; });
