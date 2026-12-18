#!/usr/bin/env python3
"""Real gateway against a loopback-only synthetic upstream; no database or external calls."""
import json
import os
import socket
import subprocess
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]

class Upstream(BaseHTTPRequestHandler):
    def do_POST(self):
        data = self.rfile.read(int(self.headers.get('Content-Length', '0')))
        result = json.dumps({'path': self.path, 'body': json.loads(data)}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(result)))
        self.end_headers()
        self.wfile.write(result)

    def log_message(self, format, *args):
        pass

class GatewaySmoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.upstream = ThreadingHTTPServer(('127.0.0.1', 0), Upstream)
        threading.Thread(target=cls.upstream.serve_forever, daemon=True).start()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            cls.port = sock.getsockname()[1]
        upstream = 'http://127.0.0.1:%d' % cls.upstream.server_port
        env = dict(os.environ, PORT=str(cls.port), AUTH_URL=upstream, AI_URL=upstream, AI_PROXY_RETRIES='0')
        cls.proc = subprocess.Popen(['node', 'apps/api-gateway/dist/main.js'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                urllib.request.urlopen('http://127.0.0.1:%d/health' % cls.port, timeout=.2).close()
                break
            except (OSError, urllib.error.URLError):
                time.sleep(.05)
        else:
            cls.tearDownClass()
            raise RuntimeError('gateway did not start')

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=5)
        cls.upstream.shutdown()
        cls.upstream.server_close()

    def post(self, path):
        req = urllib.request.Request('http://127.0.0.1:%d%s' % (self.port, path), data=b'{"question":"synthetic"}', headers={'Content-Type':'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=3) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as response:
            return response.code, json.load(response)

    def test_auth_proxy_forwards_json(self):
        status, result = self.post('/api/auth/login')
        self.assertEqual((status, result), (200, {'path':'/auth/login', 'body':{'question':'synthetic'}}))

    def test_ai_proxy_forwards_json(self):
        status, result = self.post('/ai/query')
        self.assertEqual((status, result), (200, {'path':'/ai/query', 'body':{'question':'synthetic'}}))

    def test_api_ai_proxy_forwards_json(self):
        status, result = self.post('/api/ai/query')
        self.assertEqual((status, result), (200, {'path':'/ai/query', 'body':{'question':'synthetic'}}))

if __name__ == '__main__':
    unittest.main(verbosity=2)
