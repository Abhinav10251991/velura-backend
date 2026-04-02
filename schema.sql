-- ============================================================
-- Velura Database Schema
-- Run once to create all tables:
--   psql -U your_user -d velura_db -f schema.sql
-- ============================================================

-- Users (clients and salon owners)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(120)        NOT NULL,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255)        NOT NULL,
  role          VARCHAR(20)         NOT NULL DEFAULT 'client',  -- 'client' | 'owner'
  avatar_url    TEXT,
  created_at    TIMESTAMP           NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMP           NOT NULL DEFAULT NOW()
);

-- Salons (created by users with role='owner')
CREATE TABLE IF NOT EXISTS salons (
  id          SERIAL PRIMARY KEY,
  owner_id    INTEGER      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        VARCHAR(150) NOT NULL,
  category    VARCHAR(60)  NOT NULL,
  location    VARCHAR(255) NOT NULL,
  description TEXT,
  emoji       VARCHAR(10),
  bg_color    VARCHAR(20)  DEFAULT '#F0EAE2',
  price_from  INTEGER      DEFAULT 0,
  created_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- Services offered by a salon
CREATE TABLE IF NOT EXISTS services (
  id         SERIAL PRIMARY KEY,
  salon_id   INTEGER      NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name       VARCHAR(120) NOT NULL,
  duration   VARCHAR(40)  NOT NULL,  -- e.g. '45 min', '2 hrs'
  price      INTEGER      NOT NULL,  -- stored in pence (£45 = 4500)
  created_at TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- Appointments booked by clients
CREATE TABLE IF NOT EXISTS appointments (
  id          SERIAL PRIMARY KEY,
  client_id   INTEGER     NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  salon_id    INTEGER     NOT NULL REFERENCES salons(id)   ON DELETE CASCADE,
  service_id  INTEGER     NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  date        DATE        NOT NULL,
  time        TIME        NOT NULL,
  status      VARCHAR(20) NOT NULL DEFAULT 'confirmed',  -- confirmed | pending | cancelled
  total_pence INTEGER     NOT NULL,
  created_at  TIMESTAMP   NOT NULL DEFAULT NOW()
);

-- Reviews left by clients after visits
CREATE TABLE IF NOT EXISTS reviews (
  id           SERIAL PRIMARY KEY,
  client_id    INTEGER NOT NULL REFERENCES users(id)         ON DELETE CASCADE,
  salon_id     INTEGER NOT NULL REFERENCES salons(id)        ON DELETE CASCADE,
  appointment_id INTEGER REFERENCES appointments(id)         ON DELETE SET NULL,
  rating       SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      TEXT,
  created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (client_id, appointment_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_appointments_client  ON appointments(client_id);
CREATE INDEX IF NOT EXISTS idx_appointments_salon   ON appointments(salon_id);
CREATE INDEX IF NOT EXISTS idx_appointments_date    ON appointments(date);
CREATE INDEX IF NOT EXISTS idx_services_salon       ON services(salon_id);
CREATE INDEX IF NOT EXISTS idx_reviews_salon        ON reviews(salon_id);
