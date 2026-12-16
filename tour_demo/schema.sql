PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS difficulty_levels (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS tours (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE CHECK(length(name) BETWEEN 5 AND 200),
 description TEXT NOT NULL, itinerary TEXT NOT NULL, days INTEGER NOT NULL CHECK(days>=1),
 origin TEXT NOT NULL, reference_price INTEGER NOT NULL CHECK(reference_price>0),
 difficulty_id INTEGER NOT NULL REFERENCES difficulty_levels(id), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS departures (
 id INTEGER PRIMARY KEY, tour_id INTEGER NOT NULL REFERENCES tours(id), starts_at TEXT NOT NULL,
 ends_at TEXT NOT NULL CHECK(ends_at>=starts_at), cutoff_at TEXT NOT NULL CHECK(cutoff_at<=starts_at),
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 5 AND 45), price INTEGER NOT NULL CHECK(price>0),
 open INTEGER NOT NULL DEFAULT 1 CHECK(open IN (0,1)), version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS bookings (
 id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, departure_id INTEGER NOT NULL REFERENCES departures(id),
 contact_name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL, tickets INTEGER NOT NULL CHECK(tickets BETWEEN 1 AND 10),
 unit_price INTEGER NOT NULL CHECK(unit_price>0), total INTEGER NOT NULL CHECK(total=unit_price*tickets),
 status TEXT NOT NULL CHECK(status IN ('CHO_THANH_TOAN','DA_THANH_TOAN','DA_HUY','HET_HAN')),
 created_at TEXT NOT NULL, expires_at TEXT NOT NULL, paid_at TEXT, canceled_at TEXT,
 cancel_hours INTEGER NOT NULL CHECK(cancel_hours>=0), cancellation_reason TEXT,
 version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_booking_availability ON bookings(departure_id,status,expires_at);
CREATE TABLE IF NOT EXISTS passengers (
 id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id), name TEXT NOT NULL,
 birth_date TEXT NOT NULL, gender TEXT NOT NULL, document_no TEXT, notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS payment_intents (
 id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id),
 provider TEXT NOT NULL, provider_order TEXT NOT NULL UNIQUE, payment_url TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0), status TEXT NOT NULL CHECK(status IN ('CREATED','CANCELED','EXPIRED','PAID')),
 expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
 id INTEGER PRIMARY KEY, provider TEXT NOT NULL, provider_tx TEXT NOT NULL, booking_id INTEGER REFERENCES bookings(id),
 order_code TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), status TEXT NOT NULL CHECK(status IN ('DA_XAC_MINH','CHO_DOI_SOAT','DA_HOAN')),
 received_at TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', payload_hash TEXT NOT NULL,
 UNIQUE(provider,provider_tx)
);
CREATE INDEX IF NOT EXISTS idx_payment_period ON payments(status,received_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_confirmed_payment ON payments(booking_id) WHERE status='DA_XAC_MINH';
CREATE TABLE IF NOT EXISTS refunds (
 id INTEGER PRIMARY KEY, payment_id INTEGER NOT NULL UNIQUE REFERENCES payments(id), booking_id INTEGER REFERENCES bookings(id),
 amount INTEGER NOT NULL CHECK(amount>0), status TEXT NOT NULL CHECK(status IN ('CHO_HOAN','DA_HOAN')),
 reason TEXT NOT NULL, requested_at TEXT NOT NULL, completed_at TEXT, receipt TEXT UNIQUE,
 processed_by INTEGER REFERENCES users(id), CHECK((status='DA_HOAN' AND receipt IS NOT NULL AND completed_at IS NOT NULL) OR status='CHO_HOAN')
);
CREATE TABLE IF NOT EXISTS parameters (
 code TEXT NOT NULL PRIMARY KEY, value INTEGER NOT NULL CHECK(value>=0), description TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), must_change INTEGER NOT NULL DEFAULT 0 CHECK(must_change IN (0,1)), created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS roles (code TEXT NOT NULL PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS permissions (code TEXT NOT NULL PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_roles (
 user_id INTEGER NOT NULL REFERENCES users(id), role_code TEXT NOT NULL REFERENCES roles(code),
 PRIMARY KEY(user_id,role_code)
);
CREATE TABLE IF NOT EXISTS role_permissions (
 role_code TEXT NOT NULL REFERENCES roles(code), permission_code TEXT NOT NULL REFERENCES permissions(code),
 PRIMARY KEY(role_code,permission_code)
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT NOT NULL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customer_tokens (
 token_hash TEXT NOT NULL PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id), purpose TEXT NOT NULL CHECK(purpose IN ('LINK','ACCESS')),
 expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL,
 entity_id TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_outbox (
 id INTEGER PRIMARY KEY, booking_id INTEGER REFERENCES bookings(id), recipient TEXT NOT NULL,
 subject TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('MO_PHONG','CHO_GUI','DA_GUI','LOI')),
 attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
