#!/usr/bin/env python3
"""Offline configuration regression; never prints configured secret values."""
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class ComposeSecurity(unittest.TestCase):
    def test_maps_key_is_supplied_via_environment_without_default(self):
        content = (ROOT / 'docker-compose.yml').read_text()
        matches = re.findall(r'^\s*GOOGLE_MAPS_API_KEY:\s*(.*?)\s*$', content, re.MULTILINE)
        self.assertEqual(len(matches), 1, 'Expected one Maps key setting')
        self.assertTrue(matches[0] == '${GOOGLE_MAPS_API_KEY:-}', 'Maps key must use environment without a literal default')

if __name__ == '__main__':
    unittest.main(verbosity=2)
