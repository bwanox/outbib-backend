// Synthetic-only integration checks. Creates one persistent fictional emergency record.
const assert = require('node:assert/strict');
const { sign } = require('jsonwebtoken');
const base = 'http://127.0.0.1:18086/api';
async function request(path, options) { const r = await fetch(base + path, options); return [r.status, await r.json()]; }
(async () => {
 let [s, doctors] = await request('/doctors?city=Rabat&specialty=Pediatrician');
 assert.equal(s, 200); assert.ok(doctors.some(d => d.id === 'demo-rabat-pediatrician'));
 [s] = await request('/doctors/demo-rabat-pediatrician'); assert.equal(s, 200);
 [s] = await request('/doctors', {method:'POST',headers:{'content-type':'application/json'},body:'{}'}); assert.equal(s, 403);
 let pharmacies; [s, pharmacies] = await request('/pharmacies?city=Fictionville'); assert.equal(s,200); assert.ok(pharmacies.items.some(p=>p.id==='demo-pharmacy-aurora'));
 [s] = await request('/pharmacies/demo-pharmacy-aurora'); assert.equal(s,200);
 const dto = {type:'GENERAL',title:'Synthetic gateway verification',latitude:0,longitude:0};
 const post = token => request('/emergencies/Emergency',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(dto)});
 [s] = await post(); assert.equal(s,401);
 const token = sign({sub:'synthetic-gateway-check'},'synthetic-local-access-secret-not-production',{algorithm:'HS256',expiresIn:'5m'});
 let body; [s,body] = await post(token); assert.equal(s,201); assert.equal(body.record.userId,'synthetic-gateway-check'); assert.equal(body.notificationSent,false); assert.equal(body.mode,'synthetic-local-only');
 console.log('PASS gateway doctor list/detail/read-only, pharmacy list/detail, emergency 401/201 with no notification; record',body.record.id);
})().catch(e=>{console.error(e);process.exitCode=1});
