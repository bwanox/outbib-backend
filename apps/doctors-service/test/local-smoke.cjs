// Run only against the locally seeded, read-only demo service.
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:18150';
async function get(path, status = 200) {
  const response = await fetch(base + path);
  assert.equal(response.status, status, path);
  return response.json();
}
(async () => {
  assert.equal((await get('/health')).status, 'ok');
  const doctors = await get('/doctors?city=rAbAt');
  assert(doctors.some(d => d.id === 'demo-rabat-pediatrician'));
  assert(doctors.every(d => d.city === 'Rabat'));
  const filtered = await get('/doctors?city=Rabat&specialty=Dentist');
  assert(filtered.some(d => d.id === 'demo-rabat-dentist'));
  assert(filtered.every(d => d.city === 'Rabat' && d.specialties.includes('Dentist')));
  assert.equal((await get('/doctors/demo-rabat-dentist')).name, 'Dr. Fictional Sami');
  await get('/doctors/nonexistent-synthetic-id', 404);
  assert.deepEqual(await get('/doctors?city=NotARealDemoCity'), []);
  for (const [method, path] of [['POST', '/doctors'], ['POST', '/doctors/import?query=test'], ['PATCH', '/doctors/demo-rabat-dentist'], ['PATCH', '/doctors/demo-rabat-dentist/claim']]) {
    const r = await fetch(base + path, { method, headers: {'Content-Type': 'application/json'}, body: '{}' });
    assert.equal(r.status, 403, `${method} ${path}`);
  }
  console.log('OK: health, list/filter, detail, 404, empty search, all mutations blocked');
})().catch(error => { console.error(error); process.exitCode = 1; });
