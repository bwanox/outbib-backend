#!/usr/bin/env python3
"""Live local synthetic integration check; leaves its synthetic test records intact."""
import json, os, subprocess, time, urllib.request, urllib.error, uuid
from pathlib import Path
BASE='http://127.0.0.1:18086'
PG=Path(os.environ.get('OUTBIB_PG_BIN',str(Path.home()/'.local/share/outbib-local-deps/pg/bin')))
def request(method,path,body=None,token=None,expected=200):
    h={'Content-Type':'application/json'}
    if token: h['Authorization']='Bearer '+token
    r=urllib.request.Request(BASE+path,data=json.dumps(body).encode() if body is not None else None,headers=h,method=method)
    try:
        with urllib.request.urlopen(r,timeout=10) as x: status=x.status; payload=json.load(x)
    except urllib.error.HTTPError as e: status=e.code; payload=json.load(e)
    assert status==expected,(method,path,status,payload)
    print(method,path,status)
    return payload
def sql(db,q):
    return subprocess.run([str(PG/'psql'),'-h','127.0.0.1','-p','18080','-U','outbib_local','-d','outbib_'+db,'-tAc',q],check=True,capture_output=True,text=True).stdout.strip()
for origin, expected in [('http://127.0.0.1:18087','http://127.0.0.1:18087'),('https://attacker.example','http://127.0.0.1:18087')]:
    r=urllib.request.Request(BASE+'/api/auth/login',method='OPTIONS',headers={'Origin':origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'})
    with urllib.request.urlopen(r) as response:
        allow=response.headers.get('Access-Control-Allow-Origin'); assert allow==expected
        assert (allow==origin)==(origin=='http://127.0.0.1:18087')
print('PASS CORS permits local frontend and refuses foreign origin')
uid=uuid.uuid4().hex
cred={'email':'check-'+uid+'@example.test','password':'synthetic-local-password-123'}
user=request('POST','/api/auth/register',cred,expected=201)
for _ in range(100):
    n=sql('users',f'''SELECT count(*) FROM "UserProfile" WHERE email='{cred["email"]}' ''')
    if n=='1': break
    time.sleep(.1)
assert n=='1','event projection not persisted'
token=request('POST','/api/auth/login',cred,expected=201)['accessToken']
profile=request('PATCH','/api/users/me',{'firstName':'Synthetic','lastName':'Proof'},token)
assert profile['firstName']=='Synthetic'
assert sql('users',f'''SELECT "firstName" || ' ' || "lastName" FROM "UserProfile" WHERE email='{cred["email"]}' ''')=='Synthetic Proof'
assert sql('auth',f'''SELECT count(*) FROM "User" WHERE email='{cred["email"]}' ''')=='1'
request('GET','/api/reminders',expected=401)
created=request('POST','/api/reminders',{'type':'NOTE','title':'Synthetic proof '+uid,'timezone':'UTC','scheduledAt':'2099-03-01T12:00:00.000Z'},token,201)
assert created['userId']==user['id']
assert any(x['id']==created['id'] for x in request('GET','/api/reminders',token=token))
calendar=request('GET','/api/reminders/calendar/day?date=2099-03-01&tz=UTC',token=token)
assert any(x['sourceId']==created['id'] for x in calendar['items'])
assert sql('reminders',f'''SELECT count(*) FROM "ScheduleSource" WHERE id='{created["id"]}' AND "userId"='{user["id"]}' ''')=='1'
other={'email':'other-'+uid+'@example.test','password':'synthetic-local-password-123'}
request('POST','/api/auth/register',other,expected=201)
token2=request('POST','/api/auth/login',other,expected=201)['accessToken']
assert request('GET','/api/reminders',token=token2)==[]
print('PASS persisted auth/profile/reminder; calendar and cross-user isolation verified; delivery not tested')
