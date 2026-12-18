#!/usr/bin/env python3
"""Smoke test against an already-running synthetic-only local pharmacy service."""
import json
import unittest
from urllib.error import HTTPError
from urllib.request import urlopen

BASE = 'http://127.0.0.1:18109'

def get(path):
    try:
        with urlopen(BASE + path, timeout=5) as response:
            return response.status, json.load(response)
    except HTTPError as error:
        return error.code, json.load(error)

class LocalPharmacies(unittest.TestCase):
    def test_health(self):
        self.assertEqual(get('/health'), (200, {'status': 'ok'}))

    def test_list_filter_and_detail(self):
        status, body = get('/pharmacies?city=Fictionville&q=Aurora')
        self.assertEqual(status, 200)
        self.assertEqual(body['total'], 1)
        pharmacy = body['items'][0]
        self.assertEqual(pharmacy['placeId'], 'demo-fictionville-aurora')
        self.assertEqual(get('/pharmacies/' + pharmacy['id'])[1]['id'], pharmacy['id'])
        self.assertEqual(get('/pharmacies/by-place/demo-fictionville-aurora')[1]['id'], pharmacy['id'])

    def test_nearby_order(self):
        status, body = get('/pharmacies/nearby?lat=0&lng=0&radiusMeters=500')
        self.assertEqual(status, 200)
        self.assertEqual([x['pharmacy']['placeId'] for x in body['items']],
                         ['demo-fictionville-aurora', 'demo-fictionville-orbit'])
        self.assertLess(body['items'][0]['distanceMeters'], body['items'][1]['distanceMeters'])

    def test_validation_and_missing(self):
        self.assertEqual(get('/pharmacies')[0], 400)
        self.assertEqual(get('/pharmacies/does-not-exist')[0], 404)
        self.assertEqual(get('/pharmacies/nearby?lat=bad&lng=0')[0], 400)

if __name__ == '__main__':
    unittest.main()
