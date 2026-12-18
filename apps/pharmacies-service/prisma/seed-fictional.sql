-- Synthetic demo only. No real pharmacies, contact details, or availability.
-- Insert-only: reruns never overwrite existing data with matching place IDs.
INSERT INTO "Pharmacy" ("id", "placeId", "name", "address", "city", "country", "lat", "lng", "rating", "ratingsCount", "isOpenNow", "types", "source", "updatedAt") VALUES
('demo-pharmacy-aurora', 'demo-fictionville-aurora', 'Fictional Aurora Pharmacy', '1 Imaginary Lane', 'Fictionville', 'Exampleland', 0.0000, 0.0000, 4.8, 12, NULL, ARRAY['pharmacy'], 'MANUAL', CURRENT_TIMESTAMP),
('demo-pharmacy-orbit', 'demo-fictionville-orbit', 'Fictional Orbit Pharmacy', '2 Imaginary Lane', 'Fictionville', 'Exampleland', 0.0010, 0.0000, 4.2, 8, NULL, ARRAY['pharmacy'], 'MANUAL', CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;
