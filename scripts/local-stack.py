#!/usr/bin/env python3
"""Loopback-only, synthetic-data local stack. Ctrl-C stops owned processes, preserving data."""
import http.server
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
import threading
import time
from functools import partial

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT.parent / 'outbib-frontend'
STATE = Path.home() / '.local/share/outbib-local-stack'
PG = Path(os.environ.get('OUTBIB_PG_BIN', str(Path.home() / '.local/share/outbib-local-deps/pg/bin')))
NATS = os.environ.get('OUTBIB_NATS', str(Path.home() / '.local/share/outbib-local-deps/nats-server'))
REDIS = os.environ.get('OUTBIB_REDIS', '/opt/homebrew/bin/redis-server')
PORTS = {'db': 18080, 'nats': 18081, 'redis': 18082, 'users': 18083, 'auth': 18084, 'reminders': 18085, 'gateway': 18086, 'web': 18087, 'emergencies': 18088, 'doctors': 18150, 'pharmacies': 18109}
children = []
postgres_started = False
server = None
stopping = False

def run(args, **kwargs):
    subprocess.run([str(x) for x in args], check=True, **kwargs)

def spawn(name, args, cwd, env):
    log = open(STATE / (name + '.log'), 'a')
    p = subprocess.Popen([str(x) for x in args], cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
    log.close()
    children.append(p)
    port = PORTS[name]
    for _ in range(200):
        if p.poll() is not None:
            raise RuntimeError(f'{name} exited ({p.returncode}); inspect {STATE / (name + ".log")}')
        try:
            with socket.create_connection(('127.0.0.1', port), timeout=.1):
                print(f'{name}: 127.0.0.1:{port}', flush=True)
                return
        except OSError:
            time.sleep(.1)
    raise RuntimeError(f'{name} did not start; inspect log')

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' http://127.0.0.1:18086; object-src 'none'; base-uri 'self'")
        super().end_headers()
    def do_GET(self):
        route = self.path.split('?')[0]
        if route == '/': self.path = '/index.html'
        elif (Path(self.directory) / (route.lstrip('/') + '.html')).is_file(): self.path = route + '.html'
        return super().do_GET()

def stop_handler(*_):
    global stopping
    stopping = True

signal.signal(signal.SIGTERM, stop_handler)
signal.signal(signal.SIGINT, stop_handler)
try:
    for name, port in PORTS.items():
        with socket.socket() as s:
            try: s.bind(('127.0.0.1', port))
            except OSError as e: raise RuntimeError(f'{name} port {port} unavailable; no processes were touched') from e
    for executable in [PG / 'initdb', PG / 'pg_ctl', PG / 'createdb', NATS, REDIS]:
        if not Path(executable).is_file(): raise RuntimeError(f'missing prerequisite: {executable}')
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chmod(STATE, 0o700)
    data = STATE / 'postgres'
    if data.exists() and not (data / 'PG_VERSION').is_file():
        raise RuntimeError(f'{data} exists but is not an initialized cluster; refusing to alter it')
    fresh = not data.exists()
    if fresh: run([PG / 'initdb', '-D', data, '--username=outbib_local', '--auth=trust', '--no-instructions'], stdout=subprocess.DEVNULL)
    run([PG / 'pg_ctl', '-D', data, '-l', STATE / 'postgres.log', '-o', f'-h 127.0.0.1 -p {PORTS["db"]} -k {STATE}', '-w', 'start'], stdout=subprocess.DEVNULL)
    postgres_started = True
    existing = subprocess.check_output([str(PG/'psql'), '-h', '127.0.0.1', '-p', str(PORTS['db']), '-U', 'outbib_local', '-d', 'postgres', '-Atc', 'SELECT datname FROM pg_database'], text=True).splitlines()
    for db in ('outbib_auth', 'outbib_users', 'outbib_reminders', 'outbib_doctors', 'outbib_pharmacies', 'outbib_emergencies'):
        if db not in existing:
            run([PG / 'createdb', '-h', '127.0.0.1', '-p', PORTS['db'], '-U', 'outbib_local', db])
    env = {k: os.environ[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'SSL_CERT_FILE') if k in os.environ}
    env.update(NODE_PATH=str(Path.home()/'.local/share/outbib-local-deps/node_modules'), JWT_SECRET='synthetic-local-access-secret-not-production', JWT_REFRESH_SECRET='synthetic-local-refresh-secret-not-production', NATS_URL=f'nats://127.0.0.1:{PORTS["nats"]}', REDIS_URL=f'redis://127.0.0.1:{PORTS["redis"]}', NODE_OPTIONS='--require='+str(ROOT/'scripts/local-loopback.cjs'), SCHEDULER_DISABLED='false', EXPO_NO_TELEMETRY='1', PRISMA_GENERATE_SKIP_AUTOINSTALL='1', CI='1')
    dburl = lambda db: f'postgresql://outbib_local@127.0.0.1:{PORTS["db"]}/outbib_{db}?schema=public'
    for service, db in [('auth-service','auth'), ('users-service','users'), ('reminders-service','reminders')]:
        e = dict(env, DATABASE_URL=dburl(db))
        run(['npm', 'run', 'prisma:generate', '--workspace', service], cwd=ROOT, env=e, stdout=subprocess.DEVNULL)
        run(['npm', 'run', 'prisma:migrate:deploy', '--workspace', service], cwd=ROOT, env=e, stdout=subprocess.DEVNULL)
    for service, db in [('doctors-service','doctors'), ('pharmacies-service','pharmacies'), ('emergencies-service','emergencies')]:
        directory = ROOT/'apps'/service
        prisma = ROOT/'node_modules/.bin/prisma'
        e = dict(env, DATABASE_URL=dburl(db))
        for action in (['generate'], ['migrate', 'deploy']):
            run([prisma, *action, '--schema', directory/'prisma/schema.prisma'], cwd=ROOT if service == 'emergencies-service' else directory, env=e, stdout=subprocess.DEVNULL)
    run(['node', 'prisma/seed-local.cjs'], cwd=ROOT/'apps/doctors-service', env=dict(env, DATABASE_URL=dburl('doctors')))
    run([PG/'psql', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', PORTS['db'], '-U', 'outbib_local', '-d', 'outbib_pharmacies', '-f', ROOT/'apps/pharmacies-service/prisma/seed-fictional.sql'], stdout=subprocess.DEVNULL)
    for service in ('auth-service', 'users-service', 'reminders-service', 'api-gateway'):
        run(['npm', 'run', 'build', '--workspace', service], cwd=ROOT, env=env, stdout=subprocess.DEVNULL)
    for service in ('doctors-service', 'pharmacies-service', 'emergencies-service'):
        nest = ROOT/'apps/auth-service/node_modules/.bin/nest' if service in ('pharmacies-service', 'emergencies-service') else ROOT/'apps'/service/'node_modules/.bin/nest'
        run([nest, 'build'], cwd=ROOT/'apps'/service, env=env, stdout=subprocess.DEVNULL)
    web = STATE / ('web-' + str(int(time.time())))
    run(['npx', 'expo', 'export', '--clear', '--platform', 'web', '--output-dir', web], cwd=FRONTEND, env=dict(env, EXPO_PUBLIC_LOCAL_DEMO='0', EXPO_PUBLIC_SYNTHETIC_STACK='1', EXPO_PUBLIC_API_BASE_URL=f'http://127.0.0.1:{PORTS["gateway"]}', EXPO_PUBLIC_AI_BASE_URL=f'http://127.0.0.1:{PORTS["gateway"]}/ai'))
    spawn('nats', [NATS, '-a', '127.0.0.1', '-p', PORTS['nats'], '-js', '-sd', STATE/'nats-data'], ROOT, env)
    spawn('redis', [REDIS, '--bind', '127.0.0.1', '--port', PORTS['redis'], '--appendonly', 'yes', '--dir', STATE], ROOT, env)
    for name, service, db in [('users','users-service','users'), ('auth','auth-service','auth'), ('reminders','reminders-service','reminders')]:
        spawn(name, ['node', 'dist/main.js'], ROOT/'apps'/service, dict(env, DATABASE_URL=dburl(db), PORT=str(PORTS[name])))
    spawn('doctors', ['node', 'dist/main.js'], ROOT/'apps/doctors-service', dict(env, DATABASE_URL=dburl('doctors'), PORT=str(PORTS['doctors']), DOCTORS_READ_ONLY='true', DOCTORS_AUTO_IMPORT_ON_MISS='false'))
    spawn('pharmacies', ['node', 'dist/main.js'], ROOT/'apps/pharmacies-service', dict(env, DATABASE_URL=dburl('pharmacies'), PORT=str(PORTS['pharmacies']), PHARMACIES_AUTO_SYNC_ON_MISS='false', PHARMACIES_EXTERNAL_APIS_DISABLED='true', GOOGLE_MAPS_API_KEY=''))
    spawn('emergencies', ['node', 'dist/src/main.js'], ROOT/'apps/emergencies-service', dict(env, DATABASE_URL=dburl('emergencies'), PORT=str(PORTS['emergencies']), EMERGENCIES_SYNTHETIC_LOCAL='1'))
    e = dict(env, CORS_ORIGIN=f'http://127.0.0.1:{PORTS["web"]}', PORT=str(PORTS['gateway']), AUTH_URL=f'http://127.0.0.1:{PORTS["auth"]}', USERS_URL=f'http://127.0.0.1:{PORTS["users"]}', REMINDERS_URL=f'http://127.0.0.1:{PORTS["reminders"]}', DOCTORS_URL=f'http://127.0.0.1:{PORTS["doctors"]}', PHARMACIES_URL=f'http://127.0.0.1:{PORTS["pharmacies"]}', EMERGENCIES_URL=f'http://127.0.0.1:{PORTS["emergencies"]}', AI_URL='http://127.0.0.1:1')
    spawn('gateway', ['node','dist/main.js'], ROOT/'apps/api-gateway', e)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORTS['web']), partial(Handler, directory=str(web)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f'READY http://127.0.0.1:{PORTS["web"]} data={STATE} (synthetic only)', flush=True)
    while not stopping:
        for p in children:
            if p.poll() is not None: raise RuntimeError(f'child {p.pid} unexpectedly exited: {p.returncode}')
        time.sleep(.5)
finally:
    if server: server.shutdown(); server.server_close()
    for p in reversed(children):
        if p.poll() is None: p.terminate()
    for p in reversed(children):
        try: p.wait(timeout=10)
        except subprocess.TimeoutExpired: p.kill(); p.wait()
    if postgres_started: subprocess.run([str(PG/'pg_ctl'), '-D', str(STATE/'postgres'), '-m', 'fast', '-w', 'stop'], check=False, stdout=subprocess.DEVNULL)
    print(f'Stopped owned processes; data preserved at {STATE}', flush=True)
