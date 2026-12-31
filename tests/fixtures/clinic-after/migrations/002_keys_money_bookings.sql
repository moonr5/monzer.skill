-- Copies every record into tables with keys and rules. If a copy fails, everything is rolled back and the old tables stay.
CREATE TABLE patients_new (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '');
INSERT INTO patients_new SELECT id, name, phone, coalesce(notes, '') FROM patients;
ALTER TABLE patients RENAME TO patients_v1;
ALTER TABLE patients_new RENAME TO patients;

CREATE TABLE services_new (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, price_halalas INTEGER NOT NULL CHECK (price_halalas >= 0));
INSERT INTO services_new SELECT id, name, CAST(round(price * 100) AS INTEGER) FROM services;
ALTER TABLE services RENAME TO services_v1;
ALTER TABLE services_new RENAME TO services;

CREATE TABLE bookings (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  service_id INTEGER NOT NULL REFERENCES services (id),
  price_halalas INTEGER NOT NULL,
  day TEXT NOT NULL,
  time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX bookings_service ON bookings (service_id);
-- Two people pressing Book at the same moment: the database lets one through.
CREATE UNIQUE INDEX bookings_one_per_slot ON bookings (day, time) WHERE status = 'booked';

CREATE TABLE messages (id INTEGER PRIMARY KEY, email TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
