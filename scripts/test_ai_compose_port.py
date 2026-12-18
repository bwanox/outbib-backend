#!/usr/bin/env python3
"""Check AI port alignment without inspecting secret-bearing env files."""
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class AiComposePort(unittest.TestCase):
    def test_container_port_is_explicit_and_matches_gateway_default(self):
        compose = (ROOT / 'docker-compose.yml').read_text()
        section = compose.split('  ai-service:', 1)[1].split('  # --- GATEWAY', 1)[0]
        self.assertRegex(section, r'(?m)^\s+PORT:\s*["\']?3000["\']?\s*$')
        self.assertRegex(section, r'(?m)^\s+-\s*["\']3009:3000["\']\s*$')
        gateway = (ROOT / 'apps/api-gateway/src/main.ts').read_text()
        self.assertIn('http://ai-service:3000', gateway)

if __name__ == '__main__':
    unittest.main()
