-- The tables as the first version made them. Existing databases already have these.
CREATE TABLE IF NOT EXISTS patients (id INTEGER, name TEXT, phone TEXT, notes TEXT);
CREATE TABLE IF NOT EXISTS services (id INTEGER PRIMARY KEY, name TEXT, price REAL);
