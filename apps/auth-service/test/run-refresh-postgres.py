#!/usr/bin/env python3
"""Disposable local PostgreSQL auth proof; never connects to an existing database."""
import os
import pathlib
import shutil
import socket
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[3]
PG = pathlib.Path(os.environ['PG_BIN'])
SCRATCH = pathlib.Path(os.environ['TMPDIR'])
run = pathlib.Path(tempfile.mkdtemp(prefix='outbib-auth-pg-', dir=SCRATCH))
os.chmod(run, 0o700)
started = False
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]

def call(args, **kwargs):
    subprocess.run([str(arg) for arg in args], check=True, **kwargs)

try:
    call([PG / 'initdb', '-D', run / 'data', '--username=proof', '--auth=trust', '--no-instructions'], stdout=subprocess.DEVNULL)
    call([PG / 'pg_ctl', '-D', run / 'data', '-l', run / 'postgres.log', '-o', f'-h 127.0.0.1 -p {port} -k {run}', '-w', 'start'], stdout=subprocess.DEVNULL)
    started = True
    call([PG / 'createdb', '-h', '127.0.0.1', '-p', port, '-U', 'proof', 'authdb'])
    env = os.environ.copy()
    env.update(DATABASE_URL=f'postgresql://proof@127.0.0.1:{port}/authdb?schema=public', JWT_SECRET='synthetic-only-access', JWT_REFRESH_SECRET='synthetic-only-refresh')
    call(['npm', 'run', 'prisma:migrate:deploy', '--workspace', 'auth-service'], cwd=ROOT, env=env)
    call(['node', ROOT / 'apps/auth-service/test/refresh-postgres.cjs'], cwd=ROOT, env=env)
    call(['npm', 'run', 'test:e2e', '--workspace', 'auth-service', '--', '--runInBand', '--watchman=false'], cwd=ROOT, env=env)
finally:
    if started:
        call([PG / 'pg_ctl', '-D', run / 'data', '-m', 'fast', '-w', 'stop'], stdout=subprocess.DEVNULL)
    shutil.rmtree(run)
    with socket.socket() as sock:
        sock.settimeout(.2)
        closed = sock.connect_ex(('127.0.0.1', port)) != 0
    if not closed or run.exists():
        raise RuntimeError('Disposable database cleanup verification failed')
    print('PASS disposable database stopped and removed', flush=True)
